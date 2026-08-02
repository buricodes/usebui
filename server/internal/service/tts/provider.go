package tts

import "context"

type Provider interface {
	Synthesize(ctx context.Context, text, voice string) (audio []byte, contentType string, err error)
	Available(ctx context.Context) bool
}
