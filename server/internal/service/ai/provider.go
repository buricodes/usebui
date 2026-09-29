package ai

import (
	"context"
	"encoding/json"
	"fmt"
	"time"

	"server-bui/pkg/apperr"
)

const semaphoreWaitTimeout = 5 * time.Second

type Provider interface {
	Complete(ctx context.Context, systemInstruction, message string, cacheablePrefixLen int, format json.RawMessage, onDelta func(string)) (string, error)
	Available(ctx context.Context) bool
}

var ErrProviderBusy = fmt.Errorf("provider: at capacity, try again shortly: %w", apperr.ErrBusy)

func acquireSemaphore(ctx context.Context, sem chan struct{}) (release func(), err error) {
	waitCtx, cancelWait := context.WithTimeout(ctx, semaphoreWaitTimeout)
	defer cancelWait()
	select {
	case sem <- struct{}{}:
		return func() { <-sem }, nil
	case <-waitCtx.Done():
		if ctx.Err() != nil {
			return nil, ctx.Err()
		}
		return nil, ErrProviderBusy
	}
}
