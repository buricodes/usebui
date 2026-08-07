package ai

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
)

var ErrUnknownProvider = errors.New("unknown provider")

type Service struct {
	providers map[string]Provider
}

func NewService(providers map[string]Provider) *Service {
	return &Service{providers: providers}
}

func (s *Service) Complete(
	ctx context.Context,
	provider, systemInstruction, message string,
	format json.RawMessage,
	onDelta func(string),
) (string, error) {
	p, ok := s.providers[provider]
	if !ok {
		return "", fmt.Errorf("%w: %s", ErrUnknownProvider, provider)
	}
	return p.Complete(ctx, systemInstruction, message, format, onDelta)
}

func (s *Service) Available(ctx context.Context, provider string) bool {
	p, ok := s.providers[provider]
	if !ok {
		return false
	}
	return p.Available(ctx)
}

func (s *Service) Has(provider string) bool {
	_, ok := s.providers[provider]
	return ok
}
