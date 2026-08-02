package ai

import (
	"context"
	"encoding/json"
	"fmt"
	"os/exec"
	"time"

	"server-bui/pkg/setting"
)

type ClaudeCLIProvider struct {
	binary  string
	timeout time.Duration
	sem     chan struct{}
}

func NewClaudeCLIProvider(cfg setting.ClaudeSettings) *ClaudeCLIProvider {
	return &ClaudeCLIProvider{
		binary:  cfg.Binary,
		timeout: time.Duration(cfg.TimeoutSeconds) * time.Second,
		sem:     make(chan struct{}, cfg.MaxConcurrent),
	}
}

type claudeCLIEnvelope struct {
	Result  string `json:"result"`
	IsError bool   `json:"is_error"`
}

func (p *ClaudeCLIProvider) Complete(
	ctx context.Context,
	systemInstruction, message string,
	_ json.RawMessage,
) (string, error) {
	select {
	case p.sem <- struct{}{}:
	case <-ctx.Done():
		return "", ctx.Err()
	}
	defer func() { <-p.sem }()

	timeoutCtx, cancel := context.WithTimeout(ctx, p.timeout)
	defer cancel()

	// TODO: replace Claude Code CLI subprocess with Anthropic Messages API before exposing this route to untrusted users
	// --system-prompt overrides Claude Code's default system prompt, which otherwise bakes in cwd/git status and a coding-assistant persona
	cmd := exec.CommandContext(
		timeoutCtx, p.binary, "-p", message,
		"--output-format", "json",
		"--allowedTools", "",
		"--system-prompt", systemInstruction,
	)
	out, err := cmd.Output()
	if err != nil {
		return "", fmt.Errorf("claude cli: %w", err)
	}

	var envelope claudeCLIEnvelope
	if err := json.Unmarshal(out, &envelope); err != nil {
		return "", fmt.Errorf("claude cli: parsing output: %w", err)
	}
	if envelope.IsError {
		return "", fmt.Errorf("claude cli reported an error: %s", envelope.Result)
	}

	return envelope.Result, nil
}

func (p *ClaudeCLIProvider) Available(_ context.Context) bool {
	_, err := exec.LookPath(p.binary)
	return err == nil
}
