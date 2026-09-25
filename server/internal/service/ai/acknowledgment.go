package ai

import (
	"bytes"
	"context"
	"encoding/json"
	"fmt"
	"net/http"
	"strings"
	"time"

	"server-bui/global"
	"server-bui/internal/prompt"
	"server-bui/pkg/setting"
)

var legacyAckPlaceholders = []string{"empty response", "no response", "n/a", "none", "nothing"}

func sanitizeAcknowledgmentText(text string) string {
	trimmed := strings.TrimSpace(text)
	trimmed = strings.TrimSpace(strings.Trim(trimmed, "\"'\u201c\u201d\u2018\u2019"))
	if trimmed == "" {
		return ""
	}

	if strings.EqualFold(strings.TrimRight(trimmed, ".!"), prompt.AcknowledgmentSkipSentinel) {
		return ""
	}

	wrapped := (strings.HasPrefix(trimmed, "(") && strings.HasSuffix(trimmed, ")")) ||
		(strings.HasPrefix(trimmed, "[") && strings.HasSuffix(trimmed, "]"))
	if wrapped {
		return ""
	}

	lower := strings.ToLower(strings.TrimRight(trimmed, "."))
	for _, placeholder := range legacyAckPlaceholders {
		if lower == placeholder {
			global.Logger.Warn("ack returned legacy placeholder instead of skip sentinel",
				"text", trimmed,
				"promptVersion", prompt.AcknowledgmentPromptVersion,
			)
			return ""
		}
	}
	return trimmed
}

type AcknowledgmentService struct {
	apiKey    string
	model     string
	maxTokens int
	timeout   time.Duration
	sem       chan struct{}
	client    *http.Client
}

func NewAcknowledgmentService(apiKey, model string, cfg setting.AcknowledgmentSettings) *AcknowledgmentService {
	return &AcknowledgmentService{
		apiKey:    apiKey,
		model:     model,
		maxTokens: cfg.MaxTokens,
		timeout:   time.Duration(cfg.TimeoutSeconds) * time.Second,
		sem:       make(chan struct{}, cfg.MaxConcurrent),
		client:    &http.Client{},
	}
}

func (s *AcknowledgmentService) Available() bool {
	return s.apiKey != ""
}

type claudeAPINonStreamResponse struct {
	Content []struct {
		Type string `json:"type"`
		Text string `json:"text"`
	} `json:"content"`
	Usage claudeAPIUsage `json:"usage"`
}

func (s *AcknowledgmentService) Generate(ctx context.Context, transcript string) (string, int64, error) {
	timeoutCtx, cancel := context.WithTimeout(ctx, s.timeout)
	defer cancel()

	queueStart := time.Now()
	release, err := acquireSemaphore(timeoutCtx, s.sem)
	queueMs := time.Since(queueStart).Milliseconds()
	if err != nil {
		global.Logger.Warn("ack skipped waiting for a slot", "queueMs", queueMs, "err", err)
		return "", 0, fmt.Errorf("acknowledgment: waiting for a slot: %w", err)
	}
	defer release()

	reqBody := claudeAPIRequest{
		Model:     s.model,
		MaxTokens: s.maxTokens,
		Stream:    false,
		System:    []claudeAPIContentBlock{{Type: "text", Text: prompt.AcknowledgmentSystemInstruction}},
		Messages:  []claudeAPIMessage{{Role: "user", Content: []claudeAPIContentBlock{{Type: "text", Text: transcript}}}},
	}
	payload, err := json.Marshal(reqBody)
	if err != nil {
		return "", 0, fmt.Errorf("acknowledgment: encoding request: %w", err)
	}

	httpReq, err := http.NewRequestWithContext(timeoutCtx, http.MethodPost, claudeAPIBaseURL, bytes.NewReader(payload))
	if err != nil {
		return "", 0, fmt.Errorf("acknowledgment: building request: %w", err)
	}
	setClaudeAPIHeaders(httpReq, s.apiKey)

	callStart := time.Now()
	resp, err := s.client.Do(httpReq)
	modelMs := time.Since(callStart).Milliseconds()
	if err != nil {
		return "", modelMs, fmt.Errorf("acknowledgment: %w", err)
	}
	defer resp.Body.Close()

	if resp.StatusCode != http.StatusOK {
		return "", modelMs, readClaudeAPIError(resp)
	}

	var parsed claudeAPINonStreamResponse
	if err := json.NewDecoder(resp.Body).Decode(&parsed); err != nil {
		return "", modelMs, fmt.Errorf("acknowledgment: decoding response: %w", err)
	}
	modelMs = time.Since(callStart).Milliseconds()

	var text string
	for _, block := range parsed.Content {
		if block.Type == "text" {
			text = block.Text
			break
		}
	}
	text = sanitizeAcknowledgmentText(text)

	global.Logger.Info("ack done",
		"promptVersion", prompt.AcknowledgmentPromptVersion,
		"queueMs", queueMs,
		"modelMs", modelMs,
		"spoken", text != "",
		"inputTokens", parsed.Usage.InputTokens,
		"outputTokens", parsed.Usage.OutputTokens,
	)

	return text, modelMs, nil
}
