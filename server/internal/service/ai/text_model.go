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
	noThink   bool
	cacheTTL  string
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
		noThink:   cfg.DisableThinking,
		cacheTTL:  cfg.CacheTTL,
		timeout:   time.Duration(cfg.TimeoutSeconds) * time.Second,
		sem:       make(chan struct{}, cfg.MaxConcurrent),
	}
}

func (p *TextModel) Model() string {
	return p.model
}

func MessageContent(message string, cacheablePrefixLen int) []anthropic.ContentBlock {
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
	return p.CompleteContent(ctx, systemInstruction, MessageContent(message, cacheablePrefixLen), format, onDelta)
}

func (p *TextModel) CompleteContent(
	ctx context.Context,
	systemInstruction string,
	content []anthropic.ContentBlock,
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

	req := p.request(systemInstruction, content, format)
	result, err := p.client.Stream(timeoutCtx, p.label, req, onDelta)
	if err != nil {
		return "", err
	}
	return result.Text, nil
}

type ToolCall struct {
	System      string
	Message     string
	CachePrefix int
	Tools       []json.RawMessage
	Choice      json.RawMessage
	Betas       []string
	OnText      func(string)
	OnBlock     func(anthropic.Block)
}

func (p *TextModel) CompleteWithTools(ctx context.Context, call ToolCall) (anthropic.Result, error) {
	release, err := slots.Acquire(ctx, p.sem)
	if err != nil {
		return anthropic.Result{}, err
	}
	defer release()

	timeoutCtx, cancel := context.WithTimeout(ctx, p.timeout)
	defer cancel()

	req := p.request(call.System, MessageContent(call.Message, call.CachePrefix), nil)
	req.Tools, req.ToolChoice, req.Betas = call.Tools, call.Choice, call.Betas
	return p.client.StreamBlocks(timeoutCtx, p.label, req, call.OnText, call.OnBlock)
}

func (p *TextModel) request(systemInstruction string, content []anthropic.ContentBlock, format json.RawMessage) anthropic.Request {
	req := anthropic.Request{
		Model:     p.model,
		MaxTokens: p.maxTokens,
		System:    []anthropic.ContentBlock{p.systemBlock(systemInstruction)},
		Messages:  anthropic.UserMessage(content...),
	}
	if p.effort != "" && anthropic.SupportsEffort(p.model) {
		req.Thinking = &anthropic.Thinking{Type: "adaptive"}
		req.OutputConfig = &anthropic.OutputConfig{Effort: p.effort}
	}
	if req.Thinking == nil && p.noThink {
		req.Thinking = &anthropic.Thinking{Type: "disabled"}
	}
	if len(format) > 0 {
		if req.OutputConfig == nil {
			req.OutputConfig = &anthropic.OutputConfig{}
		}
		req.OutputConfig.Format = &anthropic.OutputFormat{Type: "json_schema", Schema: format}
	}
	return req
}

func (p *TextModel) Prewarm(ctx context.Context, systemInstruction string, format json.RawMessage) error {
	timeoutCtx, cancel := context.WithTimeout(ctx, p.timeout)
	defer cancel()
	req := p.request(systemInstruction, []anthropic.ContentBlock{anthropic.Text("warm up")}, format)
	req.MaxTokens = 1
	_, err := p.client.Create(timeoutCtx, p.label+"-prewarm", req)
	return err
}

func (p *TextModel) systemBlock(systemInstruction string) anthropic.ContentBlock {
	block := anthropic.Text(systemInstruction)
	block.CacheControl = anthropic.CacheFor(p.cacheTTL)
	return block
}

func (p *TextModel) CacheLife() time.Duration {
	return anthropic.CacheLife(p.cacheTTL)
}
