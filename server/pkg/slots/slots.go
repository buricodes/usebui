package slots

import (
	"context"
	"fmt"
	"time"

	"server-bui/pkg/apperr"
)

const WaitTimeout = 5 * time.Second

var ErrBusy = fmt.Errorf("at capacity, try again shortly: %w", apperr.ErrBusy)

func Acquire(ctx context.Context, sem chan struct{}) (release func(), err error) {
	waitCtx, cancelWait := context.WithTimeout(ctx, WaitTimeout)
	defer cancelWait()
	select {
	case sem <- struct{}{}:
		return func() { <-sem }, nil
	case <-waitCtx.Done():
		if ctx.Err() != nil {
			return nil, ctx.Err()
		}
		return nil, ErrBusy
	}
}
