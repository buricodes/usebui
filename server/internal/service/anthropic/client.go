package anthropic

import (
	"bufio"
	"context"
	"encoding/json"
	"fmt"
	"net/http"
	"strings"
	"time"

	"server-bui/global"
	"server-bui/pkg/apperr"
	"server-bui/pkg/httpx"
)

const (
	messagesURL    = "https://api.anthropic.com/v1/messages"
	apiVersion     = "2023-06-01"
	maxEventBytes  = 1 << 20
	maxReplyBytes  = 4 << 20
	initialBufSize = 64 << 10
)

type Client struct {
	apiKey string
}

func New(apiKey string) *Client {
	return &Client{apiKey: apiKey}
}

func (c *Client) Available() bool {
	return c.apiKey != ""
}

func (c *Client) Stream(ctx context.Context, label string, req Request, onText func(string)) (Result, error) {
	return c.StreamBlocks(ctx, label, req, onText, nil)
}

func (c *Client) StreamBlocks(ctx context.Context, label string, req Request, onText func(string), onBlock func(Block)) (Result, error) {
	req = withChosenModel(ctx, req)
	req.Stream = true
	resp, err := c.send(ctx, req)
	if err != nil {
		return Result{}, err
	}
	defer resp.Body.Close()

	run := newStreamRun(onText, onBlock)
	scanner := bufio.NewScanner(resp.Body)
	scanner.Buffer(make([]byte, 0, initialBufSize), maxEventBytes)
	for scanner.Scan() {
		data, ok := strings.CutPrefix(scanner.Text(), "data: ")
		if !ok {
			continue
		}
		var event streamEvent
		if err := json.Unmarshal([]byte(data), &event); err != nil {
			continue
		}
		if err := run.handle(event); err != nil {
			return Result{}, err
		}
	}
	if err := scanner.Err(); err != nil {
		stopped := run.result
		stopped.StopReason = StopCutOff
		stopped.ModelMs = time.Since(run.start).Milliseconds()
		logUsage(ctx, label, req, stopped)
		return stopped, fmt.Errorf("anthropic: reading stream: %w", err)
	}
	result := run.result
	result.Text = run.text.String()
	result.Blocks = run.parts.blocks()
	result.ModelMs = time.Since(run.start).Milliseconds()
	logUsage(ctx, label, req, result)
	return result, nil
}

func (c *Client) Create(ctx context.Context, label string, req Request) (Result, error) {
	req = withChosenModel(ctx, req)
	req.Stream = false
	start := time.Now()
	resp, err := c.send(ctx, req)
	if err != nil {
		return Result{}, err
	}
	defer resp.Body.Close()

	raw, err := httpx.ReadLimited(resp.Body, maxReplyBytes)
	if err != nil {
		return Result{}, fmt.Errorf("anthropic: reading response: %w", err)
	}
	var parsed response
	if err := json.Unmarshal(raw, &parsed); err != nil {
		return Result{}, fmt.Errorf("anthropic: decoding response: %w", err)
	}
	result := Result{StopReason: parsed.StopReason, Usage: parsed.Usage, ModelMs: time.Since(start).Milliseconds()}
	result.Text, result.Blocks = finalText(parsed.Content), rawBlocks(parsed.Content)
	result.FirstTextMs = result.ModelMs
	logUsage(ctx, label, req, result)
	return result, nil
}

func (c *Client) send(ctx context.Context, req Request) (*http.Response, error) {
	payload, err := json.Marshal(req)
	if err != nil {
		return nil, fmt.Errorf("anthropic: encoding request: %w", err)
	}
	header := map[string]string{
		"Content-Type":      "application/json",
		"x-api-key":         c.apiKey,
		"anthropic-version": apiVersion,
	}
	if len(req.Betas) > 0 {
		header["anthropic-beta"] = strings.Join(req.Betas, ",")
	}
	return httpx.Do(ctx, httpx.Request{
		Provider: apperr.ProviderAnthropic,
		Method:   http.MethodPost,
		URL:      messagesURL,
		Header:   header,
		Body:     payload,
	})
}

func logUsage(ctx context.Context, label string, req Request, result Result) {
	cost := CostUSD(req.Model, result.Usage)
	meterCost(ctx, cost)
	global.Logger.Info("claude-api usage",
		"call", label,
		"model", req.Model,
		"stopReason", result.StopReason,
		"firstTextMs", result.FirstTextMs,
		"modelMs", result.ModelMs,
		"inputTokens", result.Usage.InputTokens,
		"cacheCreationInputTokens", result.Usage.CacheCreationInputTokens,
		"cacheReadInputTokens", result.Usage.CacheReadInputTokens,
		"outputTokens", result.Usage.OutputTokens,
		"webSearches", result.Usage.searches(),
		"webFetches", result.Usage.fetches(),
		"costUsd", cost,
	)
	cutShortOnPurpose := result.StopReason == StopMaxTokens && req.MaxTokens <= 1
	if (result.StopReason == StopMaxTokens || result.StopReason == StopRefusal) && !cutShortOnPurpose {
		global.Logger.Warn("claude-api reply did not finish", "call", label, "model", req.Model, "stopReason", result.StopReason, "maxTokens", req.MaxTokens, "outputTokens", result.Usage.OutputTokens)
	}
}

func rawBlocks(raw []json.RawMessage) []ContentBlock {
	blocks := make([]ContentBlock, 0, len(raw))
	for _, item := range raw {
		var block ContentBlock
		if json.Unmarshal(item, &block) == nil {
			blocks = append(blocks, block)
		}
	}
	return blocks
}

func finalText(raw []json.RawMessage) string {
	var text strings.Builder
	for _, item := range raw {
		var block responseBlock
		if json.Unmarshal(item, &block) != nil {
			continue
		}
		if block.Type != "text" {
			text.Reset()
			continue
		}
		text.WriteString(block.Text)
	}
	return text.String()
}
