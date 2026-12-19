package deepgram

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"net/url"
	"strconv"

	"server-bui/internal/service/speech"
	"server-bui/pkg/httpx"
	"server-bui/pkg/slots"
)

const (
	speechContentType = "audio/mpeg"
	maxSpeechBytes    = 10 << 20

	pcmSampleRate  = 24000
	bytesPerMs     = pcmSampleRate * 2 / 1000
	firstPartBytes = 100 * bytesPerMs
	partBytes      = 200 * bytesPerMs
)

func (c *Client) Synthesize(ctx context.Context, text string) ([]byte, string, error) {
	var audio []byte
	err := c.speak(ctx, text, url.Values{"encoding": {"mp3"}}, func(body io.Reader) error {
		var err error
		audio, err = httpx.ReadLimited(body, maxSpeechBytes)
		return err
	})
	if err != nil {
		return nil, "", err
	}
	return audio, speechContentType, nil
}

func (c *Client) SampleRate() int { return pcmSampleRate }

func (c *Client) StreamPCM(ctx context.Context, text string, onPart func(pcm []byte)) error {
	query := url.Values{"encoding": {"linear16"}, "sample_rate": {strconv.Itoa(pcmSampleRate)}, "container": {"none"}}
	return c.speak(ctx, text, query, func(body io.Reader) error {
		return splitParts(body, onPart)
	})
}

func splitParts(body io.Reader, onPart func([]byte)) error {
	pending := make([]byte, 0, partBytes*2)
	chunk := make([]byte, 16<<10)
	want, total := firstPartBytes, 0
	for {
		n, err := body.Read(chunk)
		pending = append(pending, chunk[:n]...)
		if len(pending) >= want {
			whole := len(pending) &^ 1
			total += whole
			if total > maxSpeechBytes {
				return httpx.ErrTooLarge
			}
			onPart(append([]byte(nil), pending[:whole]...))
			pending = append(pending[:0], pending[whole:]...)
			want = partBytes
		}
		if errors.Is(err, io.EOF) {
			if whole := len(pending) &^ 1; whole > 0 {
				onPart(append([]byte(nil), pending[:whole]...))
			}
			return nil
		}
		if err != nil {
			return fmt.Errorf("deepgram: reading audio stream: %w", err)
		}
	}
}

func (c *Client) speak(ctx context.Context, text string, format url.Values, read func(io.Reader) error) error {
	if c.apiKey == "" {
		return ErrNoKey
	}
	release, err := slots.Acquire(ctx, c.speech.sem)
	if err != nil {
		return err
	}
	defer release()

	timeoutCtx, cancel := context.WithTimeout(ctx, c.speech.timeout)
	defer cancel()

	payload, err := json.Marshal(map[string]string{"text": text})
	if err != nil {
		return fmt.Errorf("deepgram: encoding request: %w", err)
	}

	resp, err := c.post(timeoutCtx, c.speakURL(format), "application/json", payload)
	if err != nil {
		return err
	}
	defer resp.Body.Close()
	if err := read(resp.Body); err != nil {
		return fmt.Errorf("deepgram: reading audio: %w", err)
	}
	return nil
}

func (c *Client) SynthesizeBase64(ctx context.Context, text string) (string, string, int64, error) {
	return speech.Base64(ctx, c.Synthesize, text)
}

func (c *Client) speakURL(query url.Values) string {
	query.Set("model", c.speechModel)
	if c.speed > 0 {
		query.Set("speed", strconv.FormatFloat(c.speed, 'f', -1, 64))
	}
	if c.expressivity != 0 {
		query.Set("expressivity", strconv.FormatFloat(c.expressivity, 'f', -1, 64))
	}
	return c.baseURL + "/v2/speak?" + query.Encode()
}

func (c *Client) SpeechModel() string { return c.speechModel }
