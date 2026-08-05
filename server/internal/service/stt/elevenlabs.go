package stt

import (
	"bytes"
	"context"
	"encoding/json"
	"fmt"
	"mime/multipart"
	"net/http"
	"time"

	"server-bui/pkg/setting"
)

const elevenLabsSTTBaseURL = "https://api.elevenlabs.io"

type ElevenLabsSTTProvider struct {
	apiKey  string
	enabled bool
	modelID string
	timeout time.Duration
	sem     chan struct{}
	client  *http.Client
}

// enabled gates the provider off the USE_ELEVENLABS env var (same one TTS uses to pick its
// default provider). Unlike TTS, STT has no free fallback provider, so without this gate any
// call to /transcribe would silently spend paid ElevenLabs credits.
func NewElevenLabsSTTProvider(apiKey string, enabled bool, cfg setting.STTElevenLabsSettings) *ElevenLabsSTTProvider {
	return &ElevenLabsSTTProvider{
		apiKey:  apiKey,
		enabled: enabled,
		modelID: cfg.ModelID,
		timeout: time.Duration(cfg.TimeoutSeconds) * time.Second,
		sem:     make(chan struct{}, cfg.MaxConcurrent),
		client:  &http.Client{},
	}
}

type elevenLabsTranscriptionResponse struct {
	LanguageCode string `json:"language_code"`
	Text         string `json:"text"`
}

func (p *ElevenLabsSTTProvider) Transcribe(ctx context.Context, audio []byte, contentType string) (string, string, error) {
	if !p.enabled {
		return "", "", fmt.Errorf("%w: elevenlabs speech-to-text (set USE_ELEVENLABS=true to enable)", ErrProviderDisabled)
	}

	select {
	case p.sem <- struct{}{}:
	case <-ctx.Done():
		return "", "", ctx.Err()
	}
	defer func() { <-p.sem }()

	timeoutCtx, cancel := context.WithTimeout(ctx, p.timeout)
	defer cancel()

	body := new(bytes.Buffer)
	writer := multipart.NewWriter(body)

	if err := writer.WriteField("model_id", p.modelID); err != nil {
		return "", "", fmt.Errorf("elevenlabs: encoding model_id field: %w", err)
	}

	part, err := writer.CreateFormFile("file", "audio"+extensionFor(contentType))
	if err != nil {
		return "", "", fmt.Errorf("elevenlabs: creating file field: %w", err)
	}
	if _, err := part.Write(audio); err != nil {
		return "", "", fmt.Errorf("elevenlabs: writing audio bytes: %w", err)
	}
	if err := writer.Close(); err != nil {
		return "", "", fmt.Errorf("elevenlabs: closing multipart writer: %w", err)
	}

	url := elevenLabsSTTBaseURL + "/v1/speech-to-text"
	httpReq, err := http.NewRequestWithContext(timeoutCtx, http.MethodPost, url, body)
	if err != nil {
		return "", "", fmt.Errorf("elevenlabs: building request: %w", err)
	}
	httpReq.Header.Set("Content-Type", writer.FormDataContentType())
	httpReq.Header.Set("xi-api-key", p.apiKey)

	resp, err := p.client.Do(httpReq)
	if err != nil {
		return "", "", fmt.Errorf("elevenlabs: %w", err)
	}
	defer resp.Body.Close()

	if resp.StatusCode != http.StatusOK {
		errBody := new(bytes.Buffer)
		errBody.ReadFrom(resp.Body)
		return "", "", fmt.Errorf("elevenlabs request failed with %d: %s", resp.StatusCode, errBody.String())
	}

	var transcription elevenLabsTranscriptionResponse
	if err := json.NewDecoder(resp.Body).Decode(&transcription); err != nil {
		return "", "", fmt.Errorf("elevenlabs: parsing response: %w", err)
	}

	return transcription.Text, transcription.LanguageCode, nil
}

func (p *ElevenLabsSTTProvider) Available(_ context.Context) bool {
	return p.enabled && p.apiKey != ""
}

func extensionFor(contentType string) string {
	switch contentType {
	case "audio/wav", "audio/x-wav", "audio/wave":
		return ".wav"
	case "audio/mpeg", "audio/mp3":
		return ".mp3"
	case "audio/webm":
		return ".webm"
	case "audio/ogg":
		return ".ogg"
	case "audio/flac":
		return ".flac"
	default:
		return ".wav"
	}
}
