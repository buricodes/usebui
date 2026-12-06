package brain

import (
	"context"
	"time"

	"server-bui/internal/service/anthropic"
	"server-bui/pkg/setting"
	"server-bui/pkg/slots"
)

type API struct {
	client    *anthropic.Client
	model     string
	effort    string
	cacheTTL  string
	maxTokens int
	timeout   time.Duration
	sem       chan struct{}
}

func NewAPI(apiKey string, cfg setting.ActSettings) *API {
	return &API{
		client:    anthropic.New(apiKey),
		model:     cfg.Model,
		effort:    cfg.Effort,
		cacheTTL:  cfg.CacheTTL,
		maxTokens: cfg.MaxTokens,
		timeout:   time.Duration(cfg.TimeoutSeconds) * time.Second,
		sem:       make(chan struct{}, cfg.MaxConcurrent),
	}
}

func (a *API) Name() string {
	return setting.ActBrainAPI
}

func (a *API) Think(ctx context.Context, call Call) (Result, error) {
	release, err := slots.Acquire(ctx, a.sem)
	if err != nil {
		return Result{}, err
	}
	defer release()
	timeoutCtx, cancel := context.WithTimeout(ctx, a.timeout)
	defer cancel()
	model := a.model
	if chosen, ok := anthropic.ChosenModel(ctx); ok {
		model = chosen
	}
	result, err := a.client.Stream(timeoutCtx, "act", a.request(call), call.OnText)
	if err != nil {
		return Result{}, err
	}
	return Result{
		Text:         result.Text,
		FirstTokenMs: result.FirstTextMs,
		ModelMs:      result.ModelMs,
		InputTokens:  result.Usage.InputTokens + result.Usage.CacheReadInputTokens + result.Usage.CacheCreationInputTokens,
		OutputTokens: result.Usage.OutputTokens,
		Model:        model,
		CostUSD:      anthropic.CostUSD(model, result.Usage),
	}, nil
}

func (a *API) request(call Call) anthropic.Request {
	req := anthropic.Request{
		Model:     a.model,
		MaxTokens: a.maxTokens,
		System:    []anthropic.ContentBlock{a.cachedSystem(call.System)},
		Messages:  anthropic.UserMessage(call.Content...),
	}
	if a.effort != "" && anthropic.SupportsEffort(a.model) {
		req.OutputConfig = &anthropic.OutputConfig{Effort: a.effort}
	}
	return req
}

func (a *API) cachedSystem(system string) anthropic.ContentBlock {
	block := anthropic.Text(system)
	block.CacheControl = anthropic.CacheFor(a.cacheTTL)
	return block
}
