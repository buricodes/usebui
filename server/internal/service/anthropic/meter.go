package anthropic

import (
	"context"
	"sync"
)

type Meter struct {
	mu  sync.Mutex
	usd float64
}

type meterKey struct{}

func WithMeter(ctx context.Context) (context.Context, *Meter) {
	meter := &Meter{}
	return context.WithValue(ctx, meterKey{}, meter), meter
}

func (m *Meter) USD() float64 {
	m.mu.Lock()
	defer m.mu.Unlock()
	return m.usd
}

func meterCost(ctx context.Context, usd float64) {
	meter, ok := ctx.Value(meterKey{}).(*Meter)
	if !ok {
		return
	}
	meter.mu.Lock()
	meter.usd += usd
	meter.mu.Unlock()
}
