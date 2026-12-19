package speech

import (
	"context"
	"encoding/base64"
	"time"
)

type Synthesizer interface {
	Synthesize(ctx context.Context, text string) (audio []byte, contentType string, err error)
	SynthesizeBase64(ctx context.Context, text string) (mime, b64 string, ttsMs int64, err error)
}

type Listener interface {
	Provider() string
	RealtimeToken(ctx context.Context) (string, error)
	Transcribe(ctx context.Context, audio []byte, contentType string) (string, error)
}

type PCMStreamer interface {
	SampleRate() int
	StreamPCM(ctx context.Context, text string, onPart func(pcm []byte)) error
}

type Warmer interface {
	Warm()
}

func Base64(ctx context.Context, synthesize func(context.Context, string) ([]byte, string, error), text string) (mime, b64 string, ttsMs int64, err error) {
	started := time.Now()
	audio, mime, err := synthesize(ctx, text)
	ttsMs = time.Since(started).Milliseconds()
	if err != nil {
		return "", "", ttsMs, err
	}
	return mime, base64.StdEncoding.EncodeToString(audio), ttsMs, nil
}
