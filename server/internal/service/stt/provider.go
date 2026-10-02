package stt

import "context"

type Provider interface {
	Transcribe(ctx context.Context, audio []byte, contentType string) (text, languageCode string, err error)
	Available(ctx context.Context) bool
}

type RealtimeTokenProvider interface {
	RealtimeToken(ctx context.Context) (string, error)
}
