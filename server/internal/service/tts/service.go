package tts

import (
	"context"
	"errors"
	"fmt"
)

var ErrUnknownProvider = errors.New("unknown provider")

type Service struct {
	providers       map[string]Provider
	defaultProvider string
}

func NewService(providers map[string]Provider, defaultProvider string) *Service {
	return &Service{providers: providers, defaultProvider: defaultProvider}
}

// resolve falls back to the configured default provider when the caller doesn't name one
func (s *Service) resolve(provider string) string {
	if provider == "" {
		return s.defaultProvider
	}
	return provider
}

func (s *Service) Synthesize(ctx context.Context, provider, text, voice string) ([]byte, string, error) {
	provider = s.resolve(provider)
	p, ok := s.providers[provider]
	if !ok {
		return nil, "", fmt.Errorf("%w: %s", ErrUnknownProvider, provider)
	}
	return p.Synthesize(ctx, text, voice)
}

func (s *Service) Available(ctx context.Context, provider string) bool {
	p, ok := s.providers[s.resolve(provider)]
	if !ok {
		return false
	}
	return p.Available(ctx)
}

func (s *Service) Has(provider string) bool {
	_, ok := s.providers[s.resolve(provider)]
	return ok
}
