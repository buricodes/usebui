package elevenlabs

import (
	"bytes"
	"context"
	"encoding/json"
	"fmt"
	"mime/multipart"

	"server-bui/pkg/apperr"
	"server-bui/pkg/slots"
)

var ErrTranscriptionDisabled = fmt.Errorf("elevenlabs speech-to-text is off (set USE_ELEVENLABS=true to enable): %w", apperr.ErrUnavailable)

type transcriptionResponse struct {
	LanguageCode string `json:"language_code"`
	Text         string `json:"text"`
}

func (c *Client) Transcribe(ctx context.Context, audio []byte, contentType string) (string, string, error) {
	if !c.transcriptionEnabled {
		return "", "", ErrTranscriptionDisabled
	}

	release, err := slots.Acquire(ctx, c.transcription.sem)
	if err != nil {
		return "", "", err      
	}
	defer release()

	timeoutCtx, cancel := context.WithTimeout(ctx, c.transcription.timeout)
	defer cancel()

	body, formType, err := transcriptionForm(c.transcriptionModel, audio, contentType)
	if err != nil {
		return "", "", err
	}

	resp, err := c.post(timeoutCtx, "/v1/speech-to-text", map[string]string{"Content-Type": formType}, body)
	if err != nil {
		return "", "", err
	}
	defer resp.Body.Close()

	var transcription transcriptionResponse
	if err := json.NewDecoder(resp.Body).Decode(&transcription); err != nil {
		return "", "", fmt.Errorf("elevenlabs: parsing response: %w", err)
	}
	return transcription.Text, transcription.LanguageCode, nil
}

func (c *Client) RealtimeToken(ctx context.Context) (string, error) {
	if !c.transcriptionEnabled || c.apiKey == "" {
		return "", ErrTranscriptionDisabled
	}

	release, err := slots.Acquire(ctx, c.transcription.sem)
	if err != nil {
		return "", err
	}
	defer release()

	timeoutCtx, cancel := context.WithTimeout(ctx, c.transcription.timeout)
	defer cancel()

	resp, err := c.post(timeoutCtx, "/v1/single-use-token/realtime_scribe", map[string]string{}, nil)
	if err != nil {
		return "", err
	}
	defer resp.Body.Close()

	var token struct {
		Token string `json:"token"`
	}
	if err := json.NewDecoder(resp.Body).Decode(&token); err != nil {
		return "", fmt.Errorf("elevenlabs: parsing token response: %w", err)
	}
	if token.Token == "" {
		return "", apperr.Upstream(apperr.ProviderElevenLabs, resp.StatusCode, "token response had no token")
	}
	return token.Token, nil
}

func transcriptionForm(model string, audio []byte, contentType string) ([]byte, string, error) {
	body := new(bytes.Buffer)
	writer := multipart.NewWriter(body)
	if err := writer.WriteField("model_id", model); err != nil {
		return nil, "", fmt.Errorf("elevenlabs: encoding model_id field: %w", err)
	}
	if err := writer.WriteField("language_code", englishLanguageCode); err != nil {
		return nil, "", fmt.Errorf("elevenlabs: encoding language_code field: %w", err)
	}
	part, err := writer.CreateFormFile("file", "audio"+extensionFor(contentType))
	if err != nil {
		return nil, "", fmt.Errorf("elevenlabs: creating file field: %w", err)
	}
	if _, err := part.Write(audio); err != nil {
		return nil, "", fmt.Errorf("elevenlabs: writing audio bytes: %w", err)
	}
	if err := writer.Close(); err != nil {
		return nil, "", fmt.Errorf("elevenlabs: closing multipart writer: %w", err)
	}
	return body.Bytes(), writer.FormDataContentType(), nil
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
