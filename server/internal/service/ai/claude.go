package ai

import (
	"bufio"
	"bytes"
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
	_ json.RawMessage,
	onDelta func(string),
) (string, error) {
	select {
	case p.sem <- struct{}{}:
	case <-ctx.Done():
		return "", ctx.Err()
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
		return "", fmt.Errorf("claude cli reported an error: %s", result)
	}

	return result, nil
}

func (p *ClaudeCLIProvider) Available(_ context.Context) bool {
	_, err := exec.LookPath(p.binary)
	return err == nil
}
