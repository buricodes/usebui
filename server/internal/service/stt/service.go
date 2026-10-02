package stt

import (
	"context"
	"fmt"

	"server-bui/pkg/apperr"
)

var ErrUnknownProvider = fmt.Errorf("unknown provider: %w", apperr.ErrInvalidRequest)
var ErrProviderDisabled = fmt.Errorf("provider disabled: %w", apperr.ErrUnavailable)
var ErrNoRealtime = fmt.Errorf("provider has no realtime transcription: %w", apperr.ErrInvalidRequest)

type STTService struct {
	providers       map[string]Provider
	defaultProvider string
}

func NewService(providers map[string]Provider, defaultProvider string) *STTService {
	return &STTService{providers: providers, defaultProvider: defaultProvider}
}

func (s *STTService) resolve(provider string) string {
	if provider == "" {
		return s.defaultProvider
	}
	return provider
}

func (s *STTService) Transcribe(ctx context.Context, provider string, audio []byte, contentType string) (string, string, error) {
	provider = s.resolve(provider)
	p, ok := s.providers[provider]
	if !ok {
		return "", "", fmt.Errorf("%w: %s", ErrUnknownProvider, provider)
	}
	return p.Transcribe(ctx, audio, contentType)
}

func (s *STTService) Available(ctx context.Context, provider string) bool {
	p, ok := s.providers[s.resolve(provider)]
	if !ok {
		return false
	}
	return p.Available(ctx)
}

func (s *STTService) Has(provider string) bool {
	_, ok := s.providers[s.resolve(provider)]
	return ok
}

func (s *STTService) RealtimeToken(ctx context.Context, provider string) (string, error) {
	p, ok := s.providers[s.resolve(provider)]
	if !ok {
		return "", ErrUnknownProvider
	}
	if !p.Available(ctx) {
		return "", ErrProviderDisabled
	}
	realtime, ok := p.(RealtimeTokenProvider)
	if !ok {
		return "", ErrNoRealtime
	}
	return realtime.RealtimeToken(ctx)
}
