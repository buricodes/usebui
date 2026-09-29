package tts

import (
	"bytes"
	"context"
	"encoding/json"
	"fmt"
	"net/http"
	"time"

	"server-bui/pkg/setting"

	"server-bui/pkg/apperr"
)

const elevenLabsBaseURL = "https://api.elevenlabs.io"

type ElevenLabsProvider struct {
	apiKey         string
	defaultVoiceID string
	modelID        string
	timeout        time.Duration
	sem            chan struct{}
	client         *http.Client
}

func NewElevenLabsProvider(apiKey string, cfg setting.ElevenLabsSettings) *ElevenLabsProvider {
	return &ElevenLabsProvider{
		apiKey:         apiKey,
		defaultVoiceID: cfg.DefaultVoiceID,
		modelID:        cfg.ModelID,
		timeout:        time.Duration(cfg.TimeoutSeconds) * time.Second,
		sem:            make(chan struct{}, cfg.MaxConcurrent),
		client:         &http.Client{},
	}
}

const englishLanguageCode = "en"

type elevenLabsSpeechRequest struct {
	Text         string `json:"text"`
	ModelID      string `json:"model_id"`
	LanguageCode string `json:"language_code"`
}

func (p *ElevenLabsProvider) Synthesize(ctx context.Context, text, voice string) ([]byte, string, error) {
	select {
	case p.sem <- struct{}{}:
	case <-ctx.Done():
		return nil, "", ctx.Err()
	}
	defer func() { <-p.sem }()

	timeoutCtx, cancel := context.WithTimeout(ctx, p.timeout)
	defer cancel()

	voiceID := voice
	if voiceID == "" {
		voiceID = p.defaultVoiceID
	}

	reqBody := elevenLabsSpeechRequest{Text: text, ModelID: p.modelID, LanguageCode: englishLanguageCode}
	payload, err := json.Marshal(reqBody)
	if err != nil {
		return nil, "", fmt.Errorf("elevenlabs: encoding request: %w", err)
	}

	url := fmt.Sprintf("%s/v1/text-to-speech/%s", elevenLabsBaseURL, voiceID)
	httpReq, err := http.NewRequestWithContext(timeoutCtx, http.MethodPost, url, bytes.NewReader(payload))
	if err != nil {
		return nil, "", fmt.Errorf("elevenlabs: building request: %w", err)
	}
	httpReq.Header.Set("Content-Type", "application/json")
	httpReq.Header.Set("Accept", "audio/mpeg")
	httpReq.Header.Set("xi-api-key", p.apiKey)

	resp, err := p.client.Do(httpReq)
	if err != nil {
		return nil, "", apperr.Transport(apperr.ProviderElevenLabs, err)
	}
	defer resp.Body.Close()

	if resp.StatusCode != http.StatusOK {
		body := new(bytes.Buffer)
		body.ReadFrom(resp.Body)
		return nil, "", apperr.Upstream(apperr.ProviderElevenLabs, resp.StatusCode, body.String())
	}

	audio := new(bytes.Buffer)
	if _, err := audio.ReadFrom(resp.Body); err != nil {
		return nil, "", fmt.Errorf("elevenlabs: reading audio response: %w", err)
	}

	return audio.Bytes(), "audio/mpeg", nil
}

func (p *ElevenLabsProvider) Available(_ context.Context) bool {
	return p.apiKey != ""
}
