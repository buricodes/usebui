package ai

import (
	"bytes"
	"context"
	"encoding/json"
	"fmt"
	"net/http"
	"time"

	"server-bui/pkg/setting"
)

type OllamaProvider struct {
	baseURL string
	model   string
	timeout time.Duration
	sem     chan struct{}
	client  *http.Client
}

func NewOllamaProvider(cfg setting.OllamaSettings) *OllamaProvider {
	return &OllamaProvider{
		baseURL: cfg.BaseURL,
		model:   cfg.Model,
		timeout: time.Duration(cfg.TimeoutSeconds) * time.Second,
		sem:     make(chan struct{}, cfg.MaxConcurrent),
		client:  &http.Client{},
	}
}

type ollamaChatMessage struct {
	Role    string `json:"role"`
	Content string `json:"content"`
}

type ollamaChatRequest struct {
	Model    string              `json:"model"`
	Messages []ollamaChatMessage `json:"messages"`
	Stream   bool                `json:"stream"`
	Think    bool                `json:"think"`
	Format   json.RawMessage     `json:"format,omitempty"`
	Options  map[string]any      `json:"options"`
}

type ollamaChatResponse struct {
	Message struct {
		Content string `json:"content"`
	} `json:"message"`
}

func (p *OllamaProvider) Complete(
	ctx context.Context,
	systemInstruction, message string,
	format json.RawMessage,
) (string, error) {
	select {
	case p.sem <- struct{}{}:
	case <-ctx.Done():
		return "", ctx.Err()
	}
	defer func() { <-p.sem }()

	timeoutCtx, cancel := context.WithTimeout(ctx, p.timeout)
	defer cancel()

	reqBody := ollamaChatRequest{
		Model: p.model,
		Messages: []ollamaChatMessage{
			{Role: "system", Content: systemInstruction},
			{Role: "user", Content: message},
		},
		Stream:  false,
		Think:   false,
		Format:  format,
		Options: map[string]any{"num_predict": 300},
	}

	payload, err := json.Marshal(reqBody)
	if err != nil {
		return "", fmt.Errorf("ollama: encoding request: %w", err)
	}

	httpReq, err := http.NewRequestWithContext(
		timeoutCtx, http.MethodPost, p.baseURL+"/api/chat", bytes.NewReader(payload),
	)
	if err != nil {
		return "", fmt.Errorf("ollama: building request: %w", err)
	}
	httpReq.Header.Set("Content-Type", "application/json")

	resp, err := p.client.Do(httpReq)
	if err != nil {
		return "", fmt.Errorf("ollama: %w", err)
	}
	defer resp.Body.Close()

	if resp.StatusCode != http.StatusOK {
		return "", fmt.Errorf("ollama request failed with %d", resp.StatusCode)
	}

	var data ollamaChatResponse
	if err := json.NewDecoder(resp.Body).Decode(&data); err != nil {
		return "", fmt.Errorf("ollama: parsing response: %w", err)
	}
	return data.Message.Content, nil
}

func (p *OllamaProvider) Available(ctx context.Context) bool {
	timeoutCtx, cancel := context.WithTimeout(ctx, 1500*time.Millisecond)
	defer cancel()

	req, err := http.NewRequestWithContext(timeoutCtx, http.MethodGet, p.baseURL+"/api/tags", nil)
	if err != nil {
		return false
	}
	resp, err := p.client.Do(req)
	if err != nil {
		return false
	}
	defer resp.Body.Close()
	return resp.StatusCode == http.StatusOK
}
