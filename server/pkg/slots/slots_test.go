package slots

import (
	"context"
	"errors"
	"testing"
	"time"
)

func TestAcquire(t *testing.T) {
	sem := make(chan struct{}, 1)
	release, err := Acquire(context.Background(), sem)
	if err != nil {
		t.Fatalf("first acquire failed: %v", err)
	}

	cancelled, cancel := context.WithCancel(context.Background())
	cancel()
	if _, err := Acquire(cancelled, sem); !errors.Is(err, context.Canceled) {
		t.Errorf("full and cancelled: got %v, want context.Canceled", err)
	}

	short, cancelShort := context.WithTimeout(context.Background(), 50*time.Millisecond)
	defer cancelShort()
	if _, err := Acquire(short, sem); !errors.Is(err, context.DeadlineExceeded) {
		t.Errorf("full and caller deadline: got %v, want context.DeadlineExceeded", err)
	}

	release()
	again, err := Acquire(context.Background(), sem)
	if err != nil {
		t.Fatalf("acquire after release failed: %v", err)
	}
	again()
}
