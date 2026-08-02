package tts

import (
	"bytes"
	"context"
	"encoding/json"
	"fmt"
	"net/http"
	"time"

	"server-bui/pkg/setting"
)

type KokoroProvider struct {
	baseURL        string
	defaultVoice   string
	responseFormat string
	timeout        time.Duration
	sem            chan struct{}
	client         *http.Client
}

func NewKokoroProvider(cfg setting.KokoroSettings) *KokoroProvider {
	return &KokoroProvider{
		baseURL:        cfg.BaseURL,
		defaultVoice:   cfg.DefaultVoice,
		responseFormat: cfg.ResponseFormat,
		timeout:        time.Duration(cfg.TimeoutSeconds) * time.Second,
		sem:            make(chan struct{}, cfg.MaxConcurrent),
		client:         &http.Client{},
	}
}

type kokoroSpeechRequest struct {
	Model          string `json:"model"`
	Input          string `json:"input"`
	Voice          string `json:"voice"`
	ResponseFormat string `json:"response_format"`
}

func (p *KokoroProvider) Synthesize(ctx context.Context, text, voice string) ([]byte, string, error) {
	select {
	case p.sem <- struct{}{}:
	case <-ctx.Done():
		return nil, "", ctx.Err()
	}
	defer func() { <-p.sem }()

	timeoutCtx, cancel := context.WithTimeout(ctx, p.timeout)
	defer cancel()

	if voice == "" {
		voice = p.defaultVoice
	}

	reqBody := kokoroSpeechRequest{
		Model:          "kokoro",
		Input:          text,
		Voice:          voice,
		ResponseFormat: p.responseFormat,
	}

	payload, err := json.Marshal(reqBody)
	if err != nil {
		return nil, "", fmt.Errorf("kokoro: encoding request: %w", err)
	}

	httpReq, err := http.NewRequestWithContext(
		timeoutCtx, http.MethodPost, p.baseURL+"/v1/audio/speech", bytes.NewReader(payload),
	)
	if err != nil {
		return nil, "", fmt.Errorf("kokoro: building request: %w", err)
	}
	httpReq.Header.Set("Content-Type", "application/json")

	resp, err := p.client.Do(httpReq)
	if err != nil {
		return nil, "", fmt.Errorf("kokoro: %w", err)
	}
	defer resp.Body.Close()

	if resp.StatusCode != http.StatusOK {
		return nil, "", fmt.Errorf("kokoro request failed with %d", resp.StatusCode)
	}

	audio := new(bytes.Buffer)
	if _, err := audio.ReadFrom(resp.Body); err != nil {
		return nil, "", fmt.Errorf("kokoro: reading audio response: %w", err)
	}

	return audio.Bytes(), contentTypeFor(p.responseFormat), nil
}

func (p *KokoroProvider) Available(ctx context.Context) bool {
	timeoutCtx, cancel := context.WithTimeout(ctx, 1500*time.Millisecond)
	defer cancel()

	req, err := http.NewRequestWithContext(timeoutCtx, http.MethodGet, p.baseURL+"/health", nil)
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

func contentTypeFor(format string) string {
	switch format {
	case "wav":
		return "audio/wav"
	case "opus":
		return "audio/opus"
	case "flac":
		return "audio/flac"
	default:
		return "audio/mpeg"
	}
}
