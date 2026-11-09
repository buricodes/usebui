package ai

import (
	"context"
	"strings"
	"time"

	"server-bui/global"
	"server-bui/internal/prompt"
	"server-bui/internal/service/anthropic"
	"server-bui/pkg/slots"
)

const maxEndingLineTokens = 120

func (s *AcknowledgmentService) EndingLine(ctx context.Context, message string) (string, error) {
	release, err := slots.Acquire(ctx, s.sem)
	if err != nil {
		return "", err
	}
	defer release()

	timeoutCtx, cancel := context.WithTimeout(ctx, s.timeout)
	defer cancel()

	callStart := time.Now()
	result, err := s.client.Create(timeoutCtx, "ending", anthropic.Request{
		Model:     s.model,
		MaxTokens: maxEndingLineTokens,
		Thinking:  &anthropic.Thinking{Type: "disabled"},
		System:    []anthropic.ContentBlock{anthropic.Text(prompt.EndingLineSystemInstruction)},
		Messages:  anthropic.UserMessage(anthropic.Text(message)),
	})
	if err != nil {
		return "", err
	}
	text := withoutDashes(strings.TrimSpace(strings.Trim(strings.TrimSpace(result.Text), "\"“”")))
	global.Logger.Info("ending line done",
		"promptVersion", prompt.EndingLinePromptVersion,
		"modelMs", time.Since(callStart).Milliseconds(),
		global.UserText("text", text),
	)
	return text, nil
}

var dashReplacer = strings.NewReplacer(" — ", ", ", "—", ", ", " – ", ", ", "–", ", ", " - ", ", ")

func withoutDashes(text string) string {
	return dashReplacer.Replace(text)
}
