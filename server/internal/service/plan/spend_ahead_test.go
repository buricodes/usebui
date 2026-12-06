package plan

import (
	"context"
	"errors"
	"io"
	"log/slog"
	"sync"
	"testing"
	"time"

	"github.com/jackc/pgx/v5/pgtype"

	"server-bui/global"
	"server-bui/internal/repo"
)

type lockedStore struct {
	mu    sync.Mutex
	inner *fakeStore
	added chan struct{}
	calls int
}

func (l *lockedStore) ActiveSubscriptions(ctx context.Context, id int64) ([]repo.ActiveSubscriptionsRow, error) {
	l.mu.Lock()
	defer l.mu.Unlock()
	l.calls++
	return l.inner.ActiveSubscriptions(ctx, id)
}

func (l *lockedStore) CountUsageSince(ctx context.Context, arg repo.CountUsageSinceParams) (int64, error) {
	l.mu.Lock()
	defer l.mu.Unlock()
	l.calls++
	return l.inner.CountUsageSince(ctx, arg)
}

func (l *lockedStore) AddUsage(ctx context.Context, arg repo.AddUsageParams) error {
	l.mu.Lock()
	err := l.inner.AddUsage(ctx, arg)
	l.calls++
	l.mu.Unlock()
	l.added <- struct{}{}
	return err
}

func (l *lockedStore) LastUsageAt(ctx context.Context, arg repo.LastUsageAtParams) (pgtype.Timestamptz, error) {
	l.mu.Lock()
	defer l.mu.Unlock()
	return l.inner.LastUsageAt(ctx, arg)
}

func (l *lockedStore) storeCalls() int {
	l.mu.Lock()
	defer l.mu.Unlock()
	return l.calls
}

func waitForAdd(t *testing.T, store *lockedStore) {
	t.Helper()
	select {
	case <-store.added:
	case <-time.After(2 * time.Second):
		t.Fatal("the background spend never recorded the usage")
	}
}

func TestSpendAheadAnswersFromTheLastVerdict(t *testing.T) {
	global.Logger = slog.New(slog.NewTextHandler(io.Discard, nil))
	store := &lockedStore{inner: (&fakeStore{}).used(UsageListen, listenPerDayFree-2, now), added: make(chan struct{}, 4)}
	s := newTestService(&fakeStore{})
	s.store = store

	if err := s.SpendAhead(context.Background(), 1, UsageListen); err != nil {
		t.Fatalf("first call checks in line and passes: %v", err)
	}
	waitForAdd(t, store)
	before := store.storeCalls()
	if err := s.SpendAhead(context.Background(), 1, UsageListen); err != nil {
		t.Fatalf("second call answers from the cached verdict: %v", err)
	}
	waitForAdd(t, store)
	if store.storeCalls() == before {
		t.Fatal("the usage is still recorded, in the background")
	}
	if err := s.SpendAhead(context.Background(), 1, UsageListen); err != nil {
		t.Fatalf("the verdict is still allowed, at most one call goes over: %v", err)
	}
	deadline := time.Now().Add(2 * time.Second)
	for time.Now().Before(deadline) {
		if known, _ := s.verdicts.Get(spendKey{userID: 1, kind: UsageListen}); known.refusal != nil {
			break
		}
		time.Sleep(5 * time.Millisecond)
	}
	if err := s.SpendAhead(context.Background(), 1, UsageListen); !errors.Is(err, ErrDailyVoice) {
		t.Fatalf("the background spend found the limit, so the next call is refused at once: %v", err)
	}
}

func TestSpendAheadForgetsErrors(t *testing.T) {
	s := newTestService(&fakeStore{})
	key := spendKey{userID: 1, kind: UsageListen}
	s.remember(key, nil)
	s.remember(key, errors.New("database down"))
	if _, ok := s.verdicts.Get(key); ok {
		t.Fatal("a failed check is not cached, the next call checks in line")
	}
}

func (l *lockedStore) setUsage(events []usage) {
	l.mu.Lock()
	defer l.mu.Unlock()
	l.inner.events = events
}

func waitForVerdict(t *testing.T, s *Service, key spendKey, refused bool) {
	t.Helper()
	deadline := time.Now().Add(2 * time.Second)
	for time.Now().Before(deadline) {
		if known, ok := s.verdicts.Get(key); ok && (known.refusal != nil) == refused {
			return
		}
		time.Sleep(5 * time.Millisecond)
	}
	t.Fatalf("verdict never became refused=%v", refused)
}

func exhausted() []usage {
	return (&fakeStore{}).used(usageQuestion, 40, now.Add(-time.Hour)).events
}

func TestAgentStepAnswersFromTheLastVerdict(t *testing.T) {
	global.Logger = slog.New(slog.NewTextHandler(io.Discard, nil))
	store := &lockedStore{inner: &fakeStore{}, added: make(chan struct{}, 4)}
	s := newTestService(&fakeStore{})
	s.store = store
	key := spendKey{userID: 1, kind: checkAllowed}

	if err := s.AgentStep(context.Background(), 1); err != nil {
		t.Fatalf("first step checks in line and passes: %v", err)
	}
	store.setUsage(exhausted())
	s.allowed.Delete(1)
	if err := s.AgentStep(context.Background(), 1); err != nil {
		t.Fatalf("the cached verdict lets one step through: %v", err)
	}
	waitForVerdict(t, s, key, true)
	if err := s.AgentStep(context.Background(), 1); !errors.Is(err, ErrLimitReached) {
		t.Fatalf("the refusal found in the background is enforced: %v", err)
	}

	store.setUsage(nil)
	if err := s.AgentStep(context.Background(), 1); !errors.Is(err, ErrLimitReached) {
		t.Fatalf("the cached refusal still answers at once: %v", err)
	}
	waitForVerdict(t, s, key, false)
	if err := s.AgentStep(context.Background(), 1); err != nil {
		t.Fatalf("a refusal is rechecked in the background, so a user who paid gets through on the next call: %v", err)
	}
}

func TestAgentStepRefusedInLineWhenUnknown(t *testing.T) {
	global.Logger = slog.New(slog.NewTextHandler(io.Discard, nil))
	s := newTestService(&fakeStore{events: exhausted()})
	if err := s.AgentStep(context.Background(), 1); !errors.Is(err, ErrLimitReached) {
		t.Fatalf("an unknown user is checked in line: %v", err)
	}
	if known, _ := s.verdicts.Get(spendKey{userID: 1, kind: checkAllowed}); known.refusal == nil {
		t.Fatal("the refusal is cached")
	}
}

func TestAFastModeQuestionGivesItsTaskNewSteps(t *testing.T) {
	global.Logger = slog.New(slog.NewTextHandler(io.Discard, nil))
	s := countingService(&countingStore{fakeStore: &fakeStore{}})
	for s.AgentStep(context.Background(), 5) == nil {
	}
	if err := s.QuestionAhead(context.Background(), 5); err != nil {
		t.Fatalf("question: %v", err)
	}
	for step := range agentStepsPerQuestion {
		if err := s.AgentStep(context.Background(), 5); err != nil {
			t.Fatalf("step %d refused after a question: %v", step, err)
		}
	}
}

func TestAFastModeQuestionIsRefusedWhenThePlanIsUsed(t *testing.T) {
	global.Logger = slog.New(slog.NewTextHandler(io.Discard, nil))
	s := newTestService(&fakeStore{events: exhausted()})
	if err := s.QuestionAhead(context.Background(), 1); !errors.Is(err, ErrLimitReached) {
		t.Fatalf("got %v, want the plan limit", err)
	}
}

func TestARefusedQuestionIsRecheckedWithoutBeingCounted(t *testing.T) {
	global.Logger = slog.New(slog.NewTextHandler(io.Discard, nil))
	store := &lockedStore{inner: &fakeStore{events: exhausted()}, added: make(chan struct{}, 4)}
	s := newTestService(&fakeStore{})
	s.store = store
	key := spendKey{userID: 1, kind: checkQuestion}

	if err := s.QuestionAhead(context.Background(), 1); !errors.Is(err, ErrLimitReached) {
		t.Fatalf("got %v, want the plan limit", err)
	}
	store.setUsage(nil)
	if err := s.QuestionAhead(context.Background(), 1); !errors.Is(err, ErrLimitReached) {
		t.Fatalf("the cached refusal answers at once: %v", err)
	}
	waitForVerdict(t, s, key, false)
	if len(store.added) != 0 {
		t.Fatal("the refused question was counted by the recheck")
	}
	if err := s.QuestionAhead(context.Background(), 1); err != nil {
		t.Fatalf("after the recheck the next question goes through: %v", err)
	}
}

func TestARefusedListenIsRecheckedWithoutBeingCounted(t *testing.T) {
	global.Logger = slog.New(slog.NewTextHandler(io.Discard, nil))
	store := &lockedStore{inner: (&fakeStore{}).used(UsageListen, listenPerDayFree, now), added: make(chan struct{}, 4)}
	s := newTestService(&fakeStore{})
	s.store = store
	key := spendKey{userID: 1, kind: UsageListen}

	if err := s.SpendAhead(context.Background(), 1, UsageListen); !errors.Is(err, ErrDailyVoice) {
		t.Fatalf("got %v, want the daily voice limit", err)
	}
	store.setUsage(nil)
	if err := s.SpendAhead(context.Background(), 1, UsageListen); !errors.Is(err, ErrDailyVoice) {
		t.Fatalf("the cached refusal answers at once: %v", err)
	}
	waitForVerdict(t, s, key, false)
	if len(store.added) != 0 {
		t.Fatal("the refused listen was counted by the recheck")
	}
}
