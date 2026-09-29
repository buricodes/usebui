package ai

import (
	"bufio"
	"bytes"
	"context"
	"encoding/json"
	"fmt"
	"net/http"
	"strings"
	"time"

	"server-bui/global"
	"server-bui/pkg/setting"

	"server-bui/pkg/apperr"
)

const claudeAPIBaseURL = "https://api.anthropic.com/v1/messages"
const claudeAPIVersion = "2023-06-01"

type ClaudeAPIProvider struct {
	apiKey    string
	model     string
	maxTokens int
	effort    string
	timeout   time.Duration
	sem       chan struct{}
	client    *http.Client
}

func NewClaudeAPIProvider(apiKey string, cfg setting.AnthropicSettings) *ClaudeAPIProvider {
	return &ClaudeAPIProvider{
		apiKey:    apiKey,
		model:     cfg.Model,
		maxTokens: cfg.MaxTokens,
		effort:    cfg.Effort,
		timeout:   time.Duration(cfg.TimeoutSeconds) * time.Second,
		sem:       make(chan struct{}, cfg.MaxConcurrent),
		client:    &http.Client{},
	}
}

type claudeAPIMessage struct {
	Role    string                  `json:"role"`
	Content []claudeAPIContentBlock `json:"content"`
}

type claudeAPICacheControl struct {
	Type string `json:"type"`
}

type claudeAPIContentBlock struct {
	Type         string                 `json:"type"`
	Text         string                 `json:"text"`
	CacheControl *claudeAPICacheControl `json:"cache_control,omitempty"`
}

type claudeAPIThinking struct {
	Type string `json:"type"`
}

type claudeAPIOutputConfig struct {
	Effort string `json:"effort,omitempty"`
}

type claudeAPIRequest struct {
	Model        string                  `json:"model"`
	MaxTokens    int                     `json:"max_tokens"`
	System       []claudeAPIContentBlock `json:"system,omitempty"`
	Stream       bool                    `json:"stream"`
	Messages     []claudeAPIMessage      `json:"messages"`
	Thinking     *claudeAPIThinking      `json:"thinking,omitempty"`
	OutputConfig *claudeAPIOutputConfig  `json:"output_config,omitempty"`
}

type claudeAPIUsage struct {
	InputTokens              int `json:"input_tokens"`
	OutputTokens             int `json:"output_tokens"`
	CacheCreationInputTokens int `json:"cache_creation_input_tokens"`
	CacheReadInputTokens     int `json:"cache_read_input_tokens"`
}

type claudeAPIStreamEvent struct {
	Type  string `json:"type"`
	Delta *struct {
		Type string `json:"type"`
		Text string `json:"text"`
	} `json:"delta"`
	Error *struct {
		Type    string `json:"type"`
		Message string `json:"message"`
	} `json:"error"`
	Message *struct {
		Usage *claudeAPIUsage `json:"usage"`
	} `json:"message"`
	Usage *claudeAPIUsage `json:"usage"`
}

func setClaudeAPIHeaders(req *http.Request, apiKey string) {
	req.Header.Set("Content-Type", "application/json")
	req.Header.Set("x-api-key", apiKey)
	req.Header.Set("anthropic-version", claudeAPIVersion)
}

func readClaudeAPIError(resp *http.Response) error {
	body := new(bytes.Buffer)
	body.ReadFrom(resp.Body)
	return apperr.Upstream(apperr.ProviderAnthropic, resp.StatusCode, body.String())
}

func buildMessageContent(message string, cacheablePrefixLen int) []claudeAPIContentBlock {
	if cacheablePrefixLen <= 0 || cacheablePrefixLen >= len(message) {
		return []claudeAPIContentBlock{{Type: "text", Text: message}}
	}
	return []claudeAPIContentBlock{
		{Type: "text", Text: message[:cacheablePrefixLen], CacheControl: &claudeAPICacheControl{Type: "ephemeral"}},
		{Type: "text", Text: message[cacheablePrefixLen:]},
	}
}

func (p *ClaudeAPIProvider) Complete(
	ctx context.Context,
	systemInstruction, message string,
	cacheablePrefixLen int,
	_ json.RawMessage,
	onDelta func(string),
) (string, error) {
	release, err := acquireSemaphore(ctx, p.sem)
	if err != nil {
		return "", err
	}
	defer release()

	timeoutCtx, cancel := context.WithTimeout(ctx, p.timeout)
	defer cancel()

	reqBody := claudeAPIRequest{
		Model:     p.model,
		MaxTokens: p.maxTokens,
		System: []claudeAPIContentBlock{{
			Type:         "text",
			Text:         systemInstruction,
			CacheControl: &claudeAPICacheControl{Type: "ephemeral"},
		}},
		Stream:   true,
		Messages: []claudeAPIMessage{{Role: "user", Content: buildMessageContent(message, cacheablePrefixLen)}},
	}
	if p.effort != "" {
		reqBody.Thinking = &claudeAPIThinking{Type: "adaptive"}
		reqBody.OutputConfig = &claudeAPIOutputConfig{Effort: p.effort}
	}
	payload, err := json.Marshal(reqBody)
	if err != nil {
		return "", fmt.Errorf("claude api: encoding request: %w", err)
	}

	httpReq, err := http.NewRequestWithContext(timeoutCtx, http.MethodPost, claudeAPIBaseURL, bytes.NewReader(payload))
	if err != nil {
		return "", fmt.Errorf("claude api: building request: %w", err)
	}
	setClaudeAPIHeaders(httpReq, p.apiKey)

	resp, err := p.client.Do(httpReq)
	if err != nil {
		return "", apperr.Transport(apperr.ProviderAnthropic, err)
	}
	defer resp.Body.Close()

	if resp.StatusCode != http.StatusOK {
		return "", readClaudeAPIError(resp)
	}

	var result strings.Builder
	var usage claudeAPIUsage
	scanner := bufio.NewScanner(resp.Body)
	scanner.Buffer(make([]byte, 0, 64*1024), 1024*1024)
	for scanner.Scan() {
		line := scanner.Text()
		data, ok := strings.CutPrefix(line, "data: ")
		if !ok {
			continue
		}

		var event claudeAPIStreamEvent
		if err := json.Unmarshal([]byte(data), &event); err != nil {
			continue
		}

		if event.Type == "error" && event.Error != nil {
			return "", apperr.Upstream(apperr.ProviderAnthropic, 0, event.Error.Type+": "+event.Error.Message)
		}
		if event.Type == "content_block_delta" && event.Delta != nil && event.Delta.Type == "text_delta" {
			result.WriteString(event.Delta.Text)
			if onDelta != nil {
				onDelta(event.Delta.Text)
			}
		}
		if event.Type == "message_start" && event.Message != nil && event.Message.Usage != nil {
			u := event.Message.Usage
			usage.InputTokens = u.InputTokens
			usage.CacheCreationInputTokens = u.CacheCreationInputTokens
			usage.CacheReadInputTokens = u.CacheReadInputTokens
		}
		if event.Type == "message_delta" && event.Usage != nil {
			usage.OutputTokens = event.Usage.OutputTokens
		}
	}
	if err := scanner.Err(); err != nil {
		return "", fmt.Errorf("claude api: reading stream: %w", err)
	}

	global.Logger.Info("claude-api usage",
		"inputTokens", usage.InputTokens,
		"cacheCreationInputTokens", usage.CacheCreationInputTokens,
		"cacheReadInputTokens", usage.CacheReadInputTokens,
		"outputTokens", usage.OutputTokens,
	)

	return result.String(), nil
}

func (p *ClaudeAPIProvider) Available(_ context.Context) bool {
	return p.apiKey != ""
}
