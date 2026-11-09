package ai

import (
	"context"
	"strings"
	"time"

	"server-bui/global"
	"server-bui/internal/prompt"
	"server-bui/internal/service/anthropic"
	"server-bui/pkg/setting"
	"server-bui/pkg/slots"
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
	client    *anthropic.Client
	model     string
	maxTokens int
	timeout   time.Duration
	sem       chan struct{}
	webSem    chan struct{}
}

func NewAcknowledgmentService(apiKey, model string, cfg setting.AcknowledgmentSettings) *AcknowledgmentService {
	return &AcknowledgmentService{
		client:    anthropic.New(apiKey),
		model:     model,
		maxTokens: cfg.MaxTokens,
		timeout:   time.Duration(cfg.TimeoutSeconds) * time.Second,
		sem:       make(chan struct{}, cfg.MaxConcurrent),
		webSem:    make(chan struct{}, cfg.MaxConcurrent),
	}
}

func (s *AcknowledgmentService) Available() bool {
	return s.client.Available()
}

func (s *AcknowledgmentService) Generate(ctx context.Context, transcript string) (string, int64, error) {
	queueStart := time.Now()
	release, err := slots.Acquire(ctx, s.sem)
	queueMs := time.Since(queueStart).Milliseconds()
	if err != nil {
		global.Logger.Warn("ack skipped waiting for a slot", "queueMs", queueMs, "err", err)
		return "", 0, err
	}
	defer release()

	timeoutCtx, cancel := context.WithTimeout(ctx, s.timeout)
	defer cancel()

	callStart := time.Now()
	result, err := s.client.Create(timeoutCtx, "ack", anthropic.Request{
		Model:     s.model,
		MaxTokens: s.maxTokens,
		Thinking:  &anthropic.Thinking{Type: "disabled"},
		System:    []anthropic.ContentBlock{anthropic.Text(prompt.AcknowledgmentSystemInstruction)},
		Messages:  anthropic.UserMessage(anthropic.Text(transcript)),
	})
	modelMs := time.Since(callStart).Milliseconds()
	if err != nil {
		return "", modelMs, err
	}

	text := sanitizeAcknowledgmentText(result.Text)
	global.Logger.Info("ack done",
		"promptVersion", prompt.AcknowledgmentPromptVersion,
		"queueMs", queueMs,
		"modelMs", modelMs,
		"spoken", text != "",
		global.UserText("text", text),
	)
	return text, modelMs, nil
}
