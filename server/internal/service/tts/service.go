package tts

import (
	"context"
	"fmt"

	"server-bui/pkg/apperr"
)

var ErrUnknownProvider = fmt.Errorf("unknown provider: %w", apperr.ErrInvalidRequest)

type TTSService struct {
	providers       map[string]Provider
	defaultProvider string
}

func NewService(providers map[string]Provider, defaultProvider string) *TTSService {
	return &TTSService{providers: providers, defaultProvider: defaultProvider}
}

func (s *TTSService) resolve(provider string) string {
	if provider == "" {
		return s.defaultProvider
	}
	return provider
}

func (s *TTSService) Synthesize(ctx context.Context, provider, text, voice string) ([]byte, string, error) {
	provider = s.resolve(provider)
	p, ok := s.providers[provider]
	if !ok {
		return nil, "", fmt.Errorf("%w: %s", ErrUnknownProvider, provider)
	}
	return p.Synthesize(ctx, text, voice)
}

func (s *TTSService) Available(ctx context.Context, provider string) bool {
	p, ok := s.providers[s.resolve(provider)]
	if !ok {
		return false
	}
	return p.Available(ctx)
}

func (s *TTSService) Has(provider string) bool {
	_, ok := s.providers[s.resolve(provider)]
	return ok
}
