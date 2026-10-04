package ai

import (
	"context"
	"encoding/json"
	"time"

	"server-bui/internal/service/anthropic"
	"server-bui/pkg/setting"
	"server-bui/pkg/slots"
)

type TextModel struct {
	label     string
	client    *anthropic.Client
	model     string
	maxTokens int
	effort    string
	timeout   time.Duration
	sem       chan struct{}
}

func NewTextModel(label, apiKey string, cfg setting.AnthropicSettings) *TextModel {
	return &TextModel{
		label:     label,
		client:    anthropic.New(apiKey),
		model:     cfg.Model,
		maxTokens: cfg.MaxTokens,
		effort:    cfg.Effort,
		timeout:   time.Duration(cfg.TimeoutSeconds) * time.Second,
		sem:       make(chan struct{}, cfg.MaxConcurrent),
	}
}

func buildMessageContent(message string, cacheablePrefixLen int) []anthropic.ContentBlock {
	if cacheablePrefixLen <= 0 || cacheablePrefixLen >= len(message) {
		return []anthropic.ContentBlock{anthropic.Text(message)}
	}
	return []anthropic.ContentBlock{
		anthropic.CachedText(message[:cacheablePrefixLen]),
		anthropic.Text(message[cacheablePrefixLen:]),
	}
}

func (p *TextModel) Complete(
	ctx context.Context,
	systemInstruction, message string,
	cacheablePrefixLen int,
	format json.RawMessage,
	onDelta func(string),
) (string, error) {
	release, err := slots.Acquire(ctx, p.sem)
	if err != nil {
		return "", err
	}
	defer release()

	timeoutCtx, cancel := context.WithTimeout(ctx, p.timeout)
	defer cancel()

	req := anthropic.Request{
		Model:     p.model,
		MaxTokens: p.maxTokens,
		System:    []anthropic.ContentBlock{anthropic.CachedText(systemInstruction)},
		Messages:  anthropic.UserMessage(buildMessageContent(message, cacheablePrefixLen)...),
	}
	if p.effort != "" {
		req.Thinking = &anthropic.Thinking{Type: "adaptive"}
		req.OutputConfig = &anthropic.OutputConfig{Effort: p.effort}
	}
	if len(format) > 0 {
		if req.OutputConfig == nil {
			req.OutputConfig = &anthropic.OutputConfig{}
		}
		req.OutputConfig.Format = &anthropic.OutputFormat{Type: "json_schema", Schema: format}
	}
	result, err := p.client.Stream(timeoutCtx, p.label, req, onDelta)
	if err != nil {
		return "", err
	}
	return result.Text, nil
}
