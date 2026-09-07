package ai

import (
	"bytes"
	"context"
	"encoding/json"
	"fmt"
	"net/http"
	"time"

	"server-bui/global"
	"server-bui/pkg/setting"
)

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
	release, err := acquireSemaphore(ctx, s.sem)
	if err != nil {
		return "", 0, err
	}
	defer release()

	timeoutCtx, cancel := context.WithTimeout(ctx, s.timeout)
	defer cancel()

	message := fmt.Sprintf(
		"Respond with exactly one extremely short, self-contained spoken filler sound — a verbal pause, nothing more. Never a phrase that trails off implying more words are coming (avoid endings like \"...let me check\" or \"...one sec\", e.g. never \"Let's see...\") — a completely separate, independently-written real reply follows immediately after this, and needs to feel like its own fresh start, not a continuation of an unfinished thought. Never answer, greet back, or otherwise engage with what they actually said, even if it's just a greeting or small talk. Match the reaction to what kind of ask this sounds like — quick and assured for something simple or direct (\"Right.\", \"Yep.\", \"Mm-hm.\"), a touch more thoughtful for something that sounds involved or exploratory (\"Hm, okay.\", \"Ooh.\"), genuinely curious if it sounds unusual (\"Oh?\", \"Huh.\") — draw from a real range of natural short reactions, don't default to the same one or two every time. Just the filler sound itself, nothing else.\n\nWhat they said: %q",
		transcript,
	)

	reqBody := claudeAPIRequest{
		Model:     s.model,
		MaxTokens: s.maxTokens,
		Stream:    false,
		Messages:  []claudeAPIMessage{{Role: "user", Content: []claudeAPIContentBlock{{Type: "text", Text: message}}}},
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
	haikuMs := time.Since(callStart).Milliseconds()
	if err != nil {
		return "", haikuMs, fmt.Errorf("acknowledgment: %w", err)
	}
	defer resp.Body.Close()

	if resp.StatusCode != http.StatusOK {
		return "", haikuMs, readClaudeAPIError(resp)
	}

	var parsed claudeAPINonStreamResponse
	if err := json.NewDecoder(resp.Body).Decode(&parsed); err != nil {
		return "", haikuMs, fmt.Errorf("acknowledgment: decoding response: %w", err)
	}
	haikuMs = time.Since(callStart).Milliseconds()

	var text string
	if len(parsed.Content) > 0 {
		text = parsed.Content[0].Text
	}

	global.Logger.Info("ack haiku done",
		"haikuMs", haikuMs,
		"inputTokens", parsed.Usage.InputTokens,
		"outputTokens", parsed.Usage.OutputTokens,
	)

	return text, haikuMs, nil
}
