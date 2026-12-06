package elevenlabs

import (
	"context"
	"net/http"
	"time"

	"server-bui/pkg/apperr"
	"server-bui/pkg/httpx"
	"server-bui/pkg/setting"
)

const (
	baseURL             = "https://api.elevenlabs.io"
	englishLanguageCode = "en"
)

type limits struct {
	timeout time.Duration
	sem     chan struct{}
}

func newLimits(timeoutSeconds, maxConcurrent int) limits {
	return limits{timeout: time.Duration(timeoutSeconds) * time.Second, sem: make(chan struct{}, maxConcurrent)}
}

type Client struct {
	apiKey string

	voiceID     string
	speechModel string
	speech      limits

	transcriptionEnabled bool
	transcriptionModel   string
	transcription        limits
}

func New(apiKey string, transcriptionEnabled bool, tts setting.ElevenLabsSettings, stt setting.STTElevenLabsSettings) *Client {
	return &Client{
		apiKey:               apiKey,
		voiceID:              tts.DefaultVoiceID,
		speechModel:          tts.ModelID,
		speech:               newLimits(tts.TimeoutSeconds, tts.MaxConcurrent),
		transcriptionEnabled: transcriptionEnabled,
		transcriptionModel:   stt.ModelID,
		transcription:        newLimits(stt.TimeoutSeconds, stt.MaxConcurrent),
	}
}

func (c *Client) WithSpeechModel(model string) *Client {
	if model == "" {
		return c
	}
	copied := *c
	copied.speechModel = model
	return &copied
}

func (c *Client) post(ctx context.Context, path string, header map[string]string, body []byte) (*http.Response, error) {
	header["xi-api-key"] = c.apiKey
	return httpx.Do(ctx, httpx.Request{
		Provider: apperr.ProviderElevenLabs,
		Method:   http.MethodPost,
		URL:      baseURL + path,
		Header:   header,
		Body:     body,
	})
}
