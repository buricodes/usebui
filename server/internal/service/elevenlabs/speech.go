package elevenlabs

import (
	"context"
	"encoding/base64"
	"encoding/json"
	"fmt"
	"time"

	"server-bui/pkg/httpx"
	"server-bui/pkg/slots"
)

const (
	speechContentType = "audio/mpeg"
	maxSpeechBytes    = 10 << 20
)

type speechRequest struct {
	Text         string `json:"text"`
	ModelID      string `json:"model_id"`
	LanguageCode string `json:"language_code"`
}

func (c *Client) Synthesize(ctx context.Context, text string) ([]byte, string, error) {
	release, err := slots.Acquire(ctx, c.speech.sem)
	if err != nil {
		return nil, "", err
	}
	defer release()

	timeoutCtx, cancel := context.WithTimeout(ctx, c.speech.timeout)
	defer cancel()

	payload, err := json.Marshal(speechRequest{Text: text, ModelID: c.speechModel, LanguageCode: englishLanguageCode})
	if err != nil {
		return nil, "", fmt.Errorf("elevenlabs: encoding request: %w", err)
	}

	resp, err := c.post(timeoutCtx, "/v1/text-to-speech/"+c.voiceID, map[string]string{
		"Content-Type": "application/json",
		"Accept":       speechContentType,
	}, payload)
	if err != nil {
		return nil, "", err
	}
	defer resp.Body.Close()

	audio, err := httpx.ReadLimited(resp.Body, maxSpeechBytes)
	if err != nil {
		return nil, "", fmt.Errorf("elevenlabs: reading audio response: %w", err)
	}
	return audio, speechContentType, nil
}

func (c *Client) SynthesizeBase64(ctx context.Context, text string) (mime, b64 string, ttsMs int64, err error) {
	started := time.Now()
	audio, mime, err := c.Synthesize(ctx, text)
	ttsMs = time.Since(started).Milliseconds()
	if err != nil {
		return "", "", ttsMs, err
	}
	return mime, base64.StdEncoding.EncodeToString(audio), ttsMs, nil
}
