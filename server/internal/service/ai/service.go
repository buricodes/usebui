package ai

import (
	"context"
	"encoding/json"
	"fmt"

	"server-bui/pkg/apperr"
)

var ErrUnknownProvider = fmt.Errorf("unknown provider: %w", apperr.ErrInvalidRequest)

type AIService struct {
	providers map[string]Provider
}

func NewService(providers map[string]Provider) *AIService {
	return &AIService{providers: providers}
}

func (s *AIService) Complete(
	ctx context.Context,
	provider, systemInstruction, message string,
	cacheablePrefixLen int,
	format json.RawMessage,
	onDelta func(string),
) (string, error) {
	p, ok := s.providers[provider]
	if !ok {
		return "", fmt.Errorf("%w: %s", ErrUnknownProvider, provider)
	}
	return p.Complete(ctx, systemInstruction, message, cacheablePrefixLen, format, onDelta)
}

func (s *AIService) Available(ctx context.Context, provider string) bool {
	p, ok := s.providers[provider]
	if !ok {
		return false
	}
	return p.Available(ctx)
}

func (s *AIService) Has(provider string) bool {
	_, ok := s.providers[provider]
	return ok
}
