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
	req.Stream = true
	start := time.Now()
	resp, err := c.send(ctx, req)
	if err != nil {
		return Result{}, err
	}
	defer resp.Body.Close()

	var text strings.Builder
	result := Result{FirstTextMs: -1}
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
		switch event.Type {
		case "error":
			if event.Error != nil {
				return Result{}, apperr.Upstream(apperr.ProviderAnthropic, 0, event.Error.Type+": "+event.Error.Message)
			}
		case "message_start":
			if event.Message != nil && event.Message.Usage != nil {
				result.Usage.InputTokens = event.Message.Usage.InputTokens
				result.Usage.CacheCreationInputTokens = event.Message.Usage.CacheCreationInputTokens
				result.Usage.CacheReadInputTokens = event.Message.Usage.CacheReadInputTokens
			}
		case "content_block_delta":
			if event.Delta != nil && event.Delta.Type == "text_delta" {
				if result.FirstTextMs < 0 {
					result.FirstTextMs = time.Since(start).Milliseconds()
				}
				text.WriteString(event.Delta.Text)
				if onText != nil {
					onText(event.Delta.Text)
				}
			}
		case "message_delta":
			if event.Delta != nil && event.Delta.StopReason != "" {
				result.StopReason = event.Delta.StopReason
			}
			if event.Usage != nil {
				result.Usage.OutputTokens = event.Usage.OutputTokens
			}
		}
	}
	if err := scanner.Err(); err != nil {
		return Result{}, fmt.Errorf("anthropic: reading stream: %w", err)
	}
	result.Text = text.String()
	result.ModelMs = time.Since(start).Milliseconds()
	logUsage(label, req, result)
	return result, nil
}

func (c *Client) Create(ctx context.Context, label string, req Request) (Result, error) {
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
	for _, block := range parsed.Content {
		if block.Type == "text" {
			result.Text = block.Text
			break
		}
	}
	result.FirstTextMs = result.ModelMs
	logUsage(label, req, result)
	return result, nil
}

func (c *Client) send(ctx context.Context, req Request) (*http.Response, error) {
	payload, err := json.Marshal(req)
	if err != nil {
		return nil, fmt.Errorf("anthropic: encoding request: %w", err)
	}
	return httpx.Do(ctx, httpx.Request{
		Provider: apperr.ProviderAnthropic,
		Method:   http.MethodPost,
		URL:      messagesURL,
		Header: map[string]string{
			"Content-Type":      "application/json",
			"x-api-key":         c.apiKey,
			"anthropic-version": apiVersion,
		},
		Body: payload,
	})
}

func logUsage(label string, req Request, result Result) {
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
	)
	cutShortOnPurpose := result.StopReason == StopMaxTokens && req.MaxTokens <= 1
	if (result.StopReason == StopMaxTokens || result.StopReason == StopRefusal) && !cutShortOnPurpose {
		global.Logger.Warn("claude-api reply did not finish", "call", label, "model", req.Model, "stopReason", result.StopReason, "maxTokens", req.MaxTokens, "outputTokens", result.Usage.OutputTokens)
	}
}
