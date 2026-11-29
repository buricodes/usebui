package plan

import (
	"context"
	"errors"
	"testing"
	"time"

	"github.com/jackc/pgx/v5/pgtype"

	"server-bui/internal/models"
	"server-bui/internal/repo"
	"server-bui/pkg/setting"
)

var now = time.Date(2026, 10, 11, 15, 0, 0, 0, time.UTC)

type usage struct {
	kind string
	at   time.Time
}

type fakeStore struct {
	subs   []repo.ActiveSubscriptionsRow
	events []usage
}

func (f *fakeStore) ActiveSubscriptions(context.Context, int64) ([]repo.ActiveSubscriptionsRow, error) {
	return f.subs, nil
}

func (f *fakeStore) CountUsageSince(_ context.Context, arg repo.CountUsageSinceParams) (int64, error) {
	var n int64
	for _, e := range f.events {
		if e.kind == arg.Kind && !e.at.Before(arg.CreatedAt.Time) {
			n++
		}
	}
	return n, nil
}

func (f *fakeStore) AddUsage(_ context.Context, arg repo.AddUsageParams) error {
	f.events = append(f.events, usage{kind: arg.Kind, at: now})
	return nil
}

func (f *fakeStore) LastUsageAt(_ context.Context, arg repo.LastUsageAtParams) (pgtype.Timestamptz, error) {
	last := time.Unix(0, 0).UTC()
	for _, e := range f.events {
		if e.kind == arg.Kind && e.at.After(last) {
			last = e.at
		}
	}
	return pgtype.Timestamptz{Time: last, Valid: true}, nil
}

func (f *fakeStore) used(kind string, n int, at time.Time) *fakeStore {
	for range n {
		f.events = append(f.events, usage{kind: kind, at: at})
	}
	return f
}

func newTestService(store *fakeStore) *Service {
	s := NewService(store, map[string]models.PlanName{"prod_plus": models.PlanNamePlus}, setting.PlanAllowances{
		Free: setting.PlanAllowance{Questions: 40, PerDay: 10, FullQuality: 5},
		Plus: setting.PlanAllowance{Questions: 150},
	})
	s.now = func() time.Time { return now }
	return s
}

func plusSubscription(lastBilled time.Time) repo.ActiveSubscriptionsRow {
	return repo.ActiveSubscriptionsRow{
		ProductID:           "prod_plus",
		PreviousBillingDate: pgtype.Timestamptz{Time: lastBilled, Valid: true},
		NextBillingDate:     pgtype.Timestamptz{Time: lastBilled.AddDate(0, 1, 0), Valid: true},
	}
}

func TestAskCountsAndRefuses(t *testing.T) {
	earlierThisMonth := now.AddDate(0, 0, -5)
	lastMonth := now.AddDate(0, -1, 0)
	cases := []struct {
		name    string
		store   *fakeStore
		counted bool
		refused bool
	}{
		{"new free user", &fakeStore{}, true, false},
		{"free user out of today's questions", (&fakeStore{}).used(usageQuestion, 10, now), true, true},
		{"free user out of the month", (&fakeStore{}).used(usageQuestion, 40, earlierThisMonth), true, true},
		{"last month does not count", (&fakeStore{}).used(usageQuestion, 40, lastMonth), true, false},
		{"Bui's own turn soon after the last question", (&fakeStore{}).used(usageQuestion, 10, now.Add(-time.Minute)), false, false},
		{"Bui's own turn long after the last question", (&fakeStore{}).used(usageQuestion, 10, now.Add(-time.Hour)), false, true},
		{"Bui's own turn with no question at all", &fakeStore{}, false, true},
		{"Bui's own turn 2 hours after a question", (&fakeStore{}).used(usageQuestion, 1, now.Add(-2*time.Hour)), false, true},
		{"too many of Bui's own turns for one question", (&fakeStore{}).used(usageQuestion, 1, now.Add(-time.Minute)).used(usageProactive, 5, now), false, true},
		{"plus has no daily cap", (&fakeStore{subs: []repo.ActiveSubscriptionsRow{plusSubscription(earlierThisMonth)}}).used(usageQuestion, 30, now), true, false},
		{"plus out of the billing period", (&fakeStore{subs: []repo.ActiveSubscriptionsRow{plusSubscription(earlierThisMonth)}}).used(usageQuestion, 150, now), true, true},
		{"unknown product is free", (&fakeStore{subs: []repo.ActiveSubscriptionsRow{{ProductID: "prod_old"}}}).used(usageQuestion, 10, now), true, true},
	}
	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			before := len(tc.store.events)
			_, err := newTestService(tc.store).Ask(context.Background(), 1, tc.counted)
			if refused := errors.Is(err, ErrLimitReached) || errors.Is(err, ErrTooMany); refused != tc.refused {
				t.Fatalf("refused %v, want %v (err %v)", refused, tc.refused, err)
			}
			added := len(tc.store.events) - before
			if want := boolInt(!tc.refused); added != want {
				t.Fatalf("recorded %d questions, want %d", added, want)
			}
		})
	}
}

func TestFreeStatus(t *testing.T) {
	store := (&fakeStore{}).used(usageQuestion, 3, now.AddDate(0, 0, -2)).used(usageQuestion, 8, now).used(usageFullQuality, 4, now.AddDate(0, 0, -2))
	status, err := newTestService(store).Status(context.Background(), 1)
	if err != nil {
		t.Fatal(err)
	}
	want := models.PlanStatus{
		Plan:            models.PlanNameFree,
		Questions:       40,
		QuestionsLeft:   29,
		TodayLeft:       2,
		FullQualityLeft: 1,
		ResetsAt:        time.Date(2026, 11, 1, 0, 0, 0, 0, time.UTC),
	}
	if status != want {
		t.Fatalf("status %+v, want %+v", status, want)
	}
}

func TestFullQuality(t *testing.T) {
	cases := []struct {
		name  string
		store *fakeStore
		full  bool
		spent bool
	}{
		{"free user with full quality left", &fakeStore{}, true, true},
		{"free user out of full quality", (&fakeStore{}).used(usageFullQuality, 5, now.AddDate(0, 0, -3)), false, false},
		{"second call of the same panel", (&fakeStore{}).used(usageFullQuality, 5, now.Add(-time.Minute)), true, false},
		{"paid user", &fakeStore{subs: []repo.ActiveSubscriptionsRow{plusSubscription(now.AddDate(0, 0, -1))}}, true, false},
	}
	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			before := len(tc.store.events)
			full, err := newTestService(tc.store).FullQuality(context.Background(), 1)
			if err != nil {
				t.Fatal(err)
			}
			if full != tc.full {
				t.Fatalf("full %v, want %v", full, tc.full)
			}
			if spent := len(tc.store.events) > before; spent != tc.spent {
				t.Fatalf("spent %v, want %v", spent, tc.spent)
			}
		})
	}
}

func TestPanelAfterTheLastQuestionIsAllowed(t *testing.T) {
	store := (&fakeStore{}).used(usageQuestion, 10, now.Add(-30*time.Second))
	if _, err := newTestService(store).FullQuality(context.Background(), 1); err != nil {
		t.Fatalf("panel after the last question refused: %v", err)
	}
}

func TestSpendCaps(t *testing.T) {
	cases := []struct {
		name    string
		store   *fakeStore
		kind    string
		refused bool
	}{
		{"free panels within the month", (&fakeStore{}).used(UsageHeavy, 39, now.AddDate(0, 0, -3)), UsageHeavy, false},
		{"free panels used up for the month", (&fakeStore{}).used(UsageHeavy, 40, now.AddDate(0, 0, -3)), UsageHeavy, true},
		{"last month's panels do not count", (&fakeStore{}).used(UsageHeavy, 40, now.AddDate(0, -1, 0)), UsageHeavy, false},
		{"plus has more panels", (&fakeStore{subs: []repo.ActiveSubscriptionsRow{plusSubscription(now.AddDate(0, 0, -3))}}).used(UsageHeavy, 100, now), UsageHeavy, false},
		{"speech within the day", (&fakeStore{}).used(UsageSpeech, speechPerDayFree-1, now), UsageSpeech, false},
		{"speech used up for the day", (&fakeStore{}).used(UsageSpeech, speechPerDayFree, now), UsageSpeech, true},
		{"plus gets more speech", (&fakeStore{subs: []repo.ActiveSubscriptionsRow{plusSubscription(now.AddDate(0, 0, -3))}}).used(UsageSpeech, speechPerDayFree, now), UsageSpeech, false},
		{"listening within the day", (&fakeStore{}).used(UsageListen, listenPerDayFree-1, now), UsageListen, false},
		{"listening used up for the day", (&fakeStore{}).used(UsageListen, listenPerDayFree, now), UsageListen, true},
		{"yesterday's listening does not count", (&fakeStore{}).used(UsageListen, listenPerDayFree, now.AddDate(0, 0, -1)), UsageListen, false},
		{"out of questions long ago", (&fakeStore{}).used(usageQuestion, 40, now.AddDate(0, 0, -3)), UsageSpeech, true},
	}
	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			err := newTestService(tc.store).Spend(context.Background(), 1, tc.kind)
			refused := errors.Is(err, ErrTooMany) || errors.Is(err, ErrLimitReached) || errors.Is(err, ErrDailyVoice)
			if refused != tc.refused {
				t.Fatalf("refused %v, want %v (err %v)", refused, tc.refused, err)
			}
		})
	}
}

func boolInt(b bool) int {
	if b {
		return 1
	}
	return 0
}

type countingStore struct {
	*fakeStore
	lookups int
}

func (c *countingStore) ActiveSubscriptions(ctx context.Context, userID int64) ([]repo.ActiveSubscriptionsRow, error) {
	c.lookups++
	return c.fakeStore.ActiveSubscriptions(ctx, userID)
}

func countingService(store *countingStore) *Service {
	s := NewService(store, nil, setting.PlanAllowances{Free: setting.PlanAllowance{Questions: 40, PerDay: 10}})
	s.now = func() time.Time { return now }
	return s
}

func TestAllowedRemembersAPassForAWhile(t *testing.T) {
	store := &countingStore{fakeStore: &fakeStore{}}
	s := countingService(store)
	for range 3 {
		if err := s.Allowed(context.Background(), 1); err != nil {
			t.Fatalf("allowed: %v", err)
		}
	}
	if store.lookups != 1 {
		t.Fatalf("plan looked up %d times, want 1", store.lookups)
	}
}

func TestAllowedDoesNotRememberARefusal(t *testing.T) {
	store := &countingStore{fakeStore: (&fakeStore{}).used(usageQuestion, 40, now.Add(-time.Hour))}
	s := countingService(store)
	for range 2 {
		if err := s.Allowed(context.Background(), 1); !errors.Is(err, ErrLimitReached) {
			t.Fatalf("got %v, want the limit", err)
		}
	}
	if store.lookups != 2 {
		t.Fatalf("plan looked up %d times, want 2", store.lookups)
	}
}

func TestAQuestionCountsAsAPassedCheck(t *testing.T) {
	store := &countingStore{fakeStore: &fakeStore{}}
	s := countingService(store)
	if _, err := s.Ask(context.Background(), 1, true); err != nil {
		t.Fatalf("ask: %v", err)
	}
	if err := s.Allowed(context.Background(), 1); err != nil {
		t.Fatalf("allowed: %v", err)
	}
	if store.lookups != 1 {
		t.Fatalf("plan looked up %d times, want 1", store.lookups)
	}
}

func TestATaskGetsAFixedNumberOfStepsPerQuestion(t *testing.T) {
	s := countingService(&countingStore{fakeStore: &fakeStore{}})
	if _, err := s.Ask(context.Background(), 1, true); err != nil {
		t.Fatalf("ask: %v", err)
	}
	for step := range agentStepsPerQuestion {
		if err := s.AgentStep(context.Background(), 1); err != nil {
			t.Fatalf("step %d refused: %v", step, err)
		}
	}
	if err := s.AgentStep(context.Background(), 1); !errors.Is(err, ErrTaskStepsUsed) {
		t.Fatalf("got %v, want the steps used up", err)
	}
	if _, err := s.Ask(context.Background(), 1, true); err != nil {
		t.Fatalf("ask again: %v", err)
	}
	if err := s.AgentStep(context.Background(), 1); err != nil {
		t.Fatalf("a new question should give new steps: %v", err)
	}
}

func TestStepsAfterARestartAreLimitedToo(t *testing.T) {
	s := countingService(&countingStore{fakeStore: &fakeStore{}})
	for range agentStepsUnseen {
		if err := s.AgentStep(context.Background(), 2); err != nil {
			t.Fatalf("refused early: %v", err)
		}
	}
	if err := s.AgentStep(context.Background(), 2); !errors.Is(err, ErrTaskStepsUsed) {
		t.Fatalf("got %v, want the steps used up", err)
	}
}

func TestStepsDoNotPileUpWithoutLimit(t *testing.T) {
	s := countingService(&countingStore{fakeStore: &fakeStore{}})
	for range 10 {
		s.agents.grant(3)
	}
	taken := 0
	for s.AgentStep(context.Background(), 3) == nil {
		taken++
	}
	if taken != agentStepsBank {
		t.Fatalf("took %d steps, want the bank of %d", taken, agentStepsBank)
	}
}

func TestAnExhaustedPlanGetsNoSteps(t *testing.T) {
	store := &countingStore{fakeStore: (&fakeStore{}).used(usageQuestion, 40, now.Add(-time.Hour))}
	s := countingService(store)
	if err := s.AgentStep(context.Background(), 4); !errors.Is(err, ErrLimitReached) {
		t.Fatalf("got %v, want the plan limit", err)
	}
}

func TestAHandedOffTurnIsNotASecondQuestion(t *testing.T) {
	store := (&fakeStore{}).used(usageQuestion, 9, now.Add(-time.Hour))
	s := newTestService(store)
	ctx := context.Background()
	if _, err := s.Ask(ctx, 7, true); err != nil {
		t.Fatalf("tenth question refused: %v", err)
	}
	if _, err := s.Ask(ctx, 7, false); err != nil {
		t.Fatalf("handed off turn refused: %v", err)
	}
}

func TestOnlyAPaidPlanGetsTheFullActModel(t *testing.T) {
	free, err := newTestService(&fakeStore{}).OnPaidPlan(context.Background(), 1)
	if err != nil || free {
		t.Fatalf("free user paid=%v err=%v", free, err)
	}
	store := &fakeStore{subs: []repo.ActiveSubscriptionsRow{plusSubscription(now.AddDate(0, 0, -1))}}
	paid, err := newTestService(store).OnPaidPlan(context.Background(), 1)
	if err != nil || !paid {
		t.Fatalf("plus user paid=%v err=%v", paid, err)
	}
}

func TestHelpersAtOnceGrowWithThePlan(t *testing.T) {
	free, full, err := newTestService(&fakeStore{}).HelperAllowance(context.Background(), 1)
	if err != nil || free != 1 || full {
		t.Fatalf("free %d full %v err %v", free, full, err)
	}
	store := &fakeStore{subs: []repo.ActiveSubscriptionsRow{plusSubscription(now.AddDate(0, 0, -1))}}
	plus, full, err := newTestService(store).HelperAllowance(context.Background(), 1)
	if err != nil || plus != 3 || !full {
		t.Fatalf("plus %d full %v err %v", plus, full, err)
	}
}
