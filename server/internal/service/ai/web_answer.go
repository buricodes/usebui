package ai

import (
	"context"
	"encoding/json"
	"strings"
	"time"

	"server-bui/global"
	"server-bui/internal/prompt"
	"server-bui/internal/service/anthropic"
	"server-bui/pkg/slots"
)

const (
	maxWebAnswerTokens = 1200
	webAnswerTimeout   = 40 * time.Second
)

var webTools = []json.RawMessage{
	json.RawMessage(`{"type":"web_search_20250305","name":"web_search","max_uses":5}`),
	json.RawMessage(`{"type":"web_fetch_20250910","name":"web_fetch","max_uses":3,"max_content_tokens":6000}`),
}

func (s *AcknowledgmentService) WebAnswer(ctx context.Context, question, pageTitle, site string) (string, error) {
	timeoutCtx, cancel := context.WithTimeout(ctx, webAnswerTimeout)
	defer cancel()

	release, err := slots.Acquire(timeoutCtx, s.webSem)
	if err != nil {
		return "", err
	}
	defer release()

	callStart := time.Now()
	result, err := s.client.Create(timeoutCtx, "web-answer", anthropic.Request{
		Model:     s.model,
		MaxTokens: maxWebAnswerTokens,
		System:    []anthropic.ContentBlock{anthropic.Text(prompt.WebAnswerSystemInstruction)},
		Messages:  anthropic.UserMessage(anthropic.Text(prompt.ComposeWebAnswerMessage(question, pageTitle, site))),
		Tools:     webTools,
		Betas:     []string{"web-fetch-2025-09-10"},
		Thinking:  &anthropic.Thinking{Type: "disabled"},
	})
	if err != nil {
		return "", err
	}
	text := strings.TrimSpace(result.Text)
	global.Logger.Info("web answer done",
		"promptVersion", prompt.WebAnswerPromptVersion,
		"modelMs", time.Since(callStart).Milliseconds(),
		global.UserText("text", text),
	)
	return text, nil
}
