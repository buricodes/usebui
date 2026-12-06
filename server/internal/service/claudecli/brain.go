package claudecli

import (
	"cmp"
	"context"
	"encoding/json"
	"fmt"
	"os"
	"strings"
	"time"

	"server-bui/global"
	"server-bui/internal/service/anthropic"
	"server-bui/internal/service/brain"
	"server-bui/pkg/apperr"
	"server-bui/pkg/setting"
	"server-bui/pkg/slots"
)

const (
	warmTTL            = 90 * time.Second
	failureDetailRunes = 300
	configDirEnv       = "ACT_CLAUDE_CONFIG_DIR"
)

type Brain struct {
	process process
	model   string
	effort  string
	timeout time.Duration
	sem     chan struct{}
	pool    *warmPool
}

func New(cfg setting.ActSettings) *Brain {
	binary := locate(cfg.ClaudePath)
	if binary == "" {
		global.Logger.Warn("claude cli not found, fast mode will fail until it is installed", "claudePath", cfg.ClaudePath)
	}
	dir, err := workingDir()
	if err != nil {
		global.Logger.Warn("claude cli working dir not created", "error", err.Error())
	}
	proc := process{binary: binary, dir: dir, env: environment(os.Environ(), expandHome(cmp.Or(cfg.ClaudeConfigDir, os.Getenv(configDirEnv))))}
	return &Brain{
		process: proc,
		model:   cfg.Model,
		effort:  cfg.Effort,
		timeout: time.Duration(cfg.TimeoutSeconds) * time.Second,
		sem:     make(chan struct{}, cfg.MaxConcurrent),
		pool:    newWarmPool(proc.spawn, warmTTL, cfg.MaxConcurrent),
	}
}

func (b *Brain) Name() string {
	return setting.ActBrainClaudeCLI
}

func (b *Brain) Think(ctx context.Context, call brain.Call) (brain.Result, error) {
	if b.process.binary == "" {
		return brain.Result{}, fmt.Errorf("claude cli not found: %w", apperr.ErrUnavailable)
	}
	release, err := slots.Acquire(ctx, b.sem)
	if err != nil {
		return brain.Result{}, err
	}
	defer release()
	ctx, cancel := context.WithTimeout(ctx, b.timeout)
	defer cancel()
	stdin, err := userMessage(call)
	if err != nil {
		return brain.Result{}, err
	}
	start := time.Now()
	model := b.model
	if chosen, ok := anthropic.ChosenModel(ctx); ok {
		model = chosen
	}
	proc, warm, err := b.start(call.UserID, arguments(call.System, model, b.effort))
	if err != nil {
		return brain.Result{}, fmt.Errorf("claude cli: starting: %v: %w", err, apperr.ErrUnavailable)
	}
	reader := newOutputReader(start, call.OnText)
	stderr, runErr := proc.send(ctx, stdin, reader.line)
	result := brain.Result{
		Warm:         warm,
		Text:         reader.text.String(),
		FirstTokenMs: reader.firstTokenMs,
		ModelMs:      time.Since(start).Milliseconds(),
		InputTokens:  reader.usage.InputTokens + reader.usage.CacheReadInputTokens + reader.usage.CacheCreationInputTokens,
		OutputTokens: reader.usage.OutputTokens,
		Model:        model,
		CostUSD: anthropic.CostUSD(model, anthropic.Usage{
			InputTokens:              reader.usage.InputTokens,
			OutputTokens:             reader.usage.OutputTokens,
			CacheReadInputTokens:     reader.usage.CacheReadInputTokens,
			CacheCreationInputTokens: reader.usage.CacheCreationInputTokens,
		}),
	}
	return result, failure(ctx, reader, stderr, runErr)
}

func (b *Brain) Prepare(userID int64, system string) {
	if b.process.binary == "" {
		return
	}
	if err := b.pool.prepare(userID, arguments(system, b.model, b.effort)); err != nil {
		global.Logger.Warn("act warm prepare failed", "error", err.Error())
		return
	}
	global.Logger.Info("act warm prepared", "warmProcesses", b.pool.size())
}

func (b *Brain) Close() {
	b.pool.close()
}

func (b *Brain) start(userID int64, args []string) (child, bool, error) {
	warm, reason := b.pool.take(userID, args)
	if warm != nil {
		global.Logger.Info("act warm used")
		return warm, true, nil
	}
	global.Logger.Info("act warm missed", "reason", reason)
	cold, err := b.process.spawn(args)
	return cold, false, err
}

func failure(ctx context.Context, reader *outputReader, stderr string, runErr error) error {
	if err := ctx.Err(); err != nil {
		return err
	}
	if reader.failure != "" {
		global.Logger.Warn("claude cli reported an error", global.UserPreview("detail", strings.TrimSpace(reader.failure), failureDetailRunes))
		return fmt.Errorf("claude cli: error result: %w", apperr.ErrUnavailable)
	}
	if !reader.finished {
		global.Logger.Warn("claude cli stopped before its reply finished", "runError", fmt.Sprint(runErr), "partialBytes", reader.text.Len(), global.UserPreview("stderr", strings.TrimSpace(stderr), failureDetailRunes))
		return fmt.Errorf("claude cli: no complete reply: %w", apperr.ErrUnavailable)
	}
	return nil
}

func userMessage(call brain.Call) ([]byte, error) {
	message := map[string]any{
		"type":    "user",
		"message": map[string]any{"role": "user", "content": call.Content},
	}
	raw, err := json.Marshal(message)
	if err != nil {
		return nil, fmt.Errorf("claude cli: encoding message: %w", err)
	}
	return append(raw, '\n'), nil
}
