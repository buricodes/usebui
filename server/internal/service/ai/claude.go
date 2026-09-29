package ai

import (
	"bufio"
	"bytes"
	"context"
	"encoding/json"
	"fmt"
	"os"
	"os/exec"
	"strings"
	"time"

	"server-bui/pkg/setting"

	"server-bui/pkg/apperr"
)

// claudeCLIBlockedEnvVars are stripped from the subprocess's environment before it starts.
// The claude CLI disables claude.ai-login-based connectors whenever ANTHROPIC_API_KEY (or
// another auth source) is present in its environment, in favor of API-key auth — which isn't
// what this provider wants: it exists specifically to use the operator's claude.ai login, not
// an API key. That key still lives in this Go process's own environment for ClaudeAPIProvider;
// it just must not leak into this specific subprocess.
var claudeCLIBlockedEnvVars = []string{"ANTHROPIC_API_KEY"}

func filteredEnviron() []string {
	env := os.Environ()
	filtered := make([]string, 0, len(env))
	for _, entry := range env {
		blocked := false
		for _, key := range claudeCLIBlockedEnvVars {
			if strings.HasPrefix(entry, key+"=") {
				blocked = true
				break
			}
		}
		if !blocked {
			filtered = append(filtered, entry)
		}
	}
	return filtered
}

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

type claudeStreamLine struct {
	Type  string `json:"type"`
	Event *struct {
		Type  string `json:"type"`
		Delta *struct {
			Type string `json:"type"`
			Text string `json:"text"`
		} `json:"delta"`
	} `json:"event"`
	Result  string `json:"result"`
	IsError bool   `json:"is_error"`
}

func (p *ClaudeCLIProvider) Complete(
	ctx context.Context,
	systemInstruction, message string,
	_ int,
	_ json.RawMessage,
	onDelta func(string),
) (string, error) {
	waitCtx, cancelWait := context.WithTimeout(ctx, semaphoreWaitTimeout)
	defer cancelWait()
	select {
	case p.sem <- struct{}{}:
	case <-waitCtx.Done():
		if ctx.Err() != nil {
			return "", ctx.Err()
		}
		return "", ErrProviderBusy
	}
	defer func() { <-p.sem }()

	timeoutCtx, cancel := context.WithTimeout(ctx, p.timeout)
	defer cancel()

	cmd := exec.CommandContext(
		timeoutCtx, p.binary, "-p", message,
		"--output-format", "stream-json",
		"--include-partial-messages",
		"--verbose",
		"--allowedTools", "",
		"--system-prompt", systemInstruction,
	)

	cmd.Env = filteredEnviron()

	stdout, err := cmd.StdoutPipe()
	if err != nil {
		return "", fmt.Errorf("claude cli: attaching stdout: %w", err)
	}
	var stderr bytes.Buffer
	cmd.Stderr = &stderr

	if err := cmd.Start(); err != nil {
		return "", fmt.Errorf("claude cli: starting: %w", err)
	}

	var result string
	var isError bool
	var gotResult bool

	scanner := bufio.NewScanner(stdout)
	scanner.Buffer(make([]byte, 0, 64*1024), 1024*1024)
	for scanner.Scan() {
		var line claudeStreamLine
		if err := json.Unmarshal(scanner.Bytes(), &line); err != nil {
			continue
		}

		switch line.Type {
		case "stream_event":
			if line.Event != nil && line.Event.Type == "content_block_delta" &&
				line.Event.Delta != nil && line.Event.Delta.Type == "text_delta" &&
				onDelta != nil {
				onDelta(line.Event.Delta.Text)
			}
		case "result":
			result = line.Result
			isError = line.IsError
			gotResult = true
		}
	}
	scanErr := scanner.Err()

	waitErr := cmd.Wait()
	if waitErr != nil {
		if stderr.Len() > 0 {
			return "", fmt.Errorf("claude cli: %w: %s", waitErr, stderr.String())
		}
		return "", fmt.Errorf("claude cli: %w", waitErr)
	}
	if scanErr != nil {
		return "", fmt.Errorf("claude cli: reading output: %w", scanErr)
	}
	if !gotResult {
		return "", fmt.Errorf("claude cli: no result event in output")
	}
	if isError {
		return "", apperr.Upstream(apperr.ProviderClaudeCLI, 0, result)
	}

	return result, nil
}

func (p *ClaudeCLIProvider) Available(_ context.Context) bool {
	_, err := exec.LookPath(p.binary)
	return err == nil
}
