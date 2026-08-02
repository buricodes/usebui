package ai

import (
	"context"
	"encoding/json"
)

type Provider interface {
	Complete(ctx context.Context, systemInstruction, message string, format json.RawMessage) (string, error)
	Available(ctx context.Context) bool
}
