package plan

import (
	"context"
	"errors"
	"fmt"
	"time"

	"github.com/jackc/pgx/v5/pgtype"

	"server-bui/internal/models"
	"server-bui/internal/repo"
	"server-bui/pkg/setting"
	"server-bui/pkg/ttlcache"
)

var (
	ErrLimitReached = errors.New("plan: no questions left")
	ErrTooMany      = errors.New("plan: too many requests of this kind")
	ErrDailyVoice   = errors.New("plan: today's voice allowance is used")
)

const (
	usageQuestion        = "question"
	usageFullQuality     = "full_quality"
	usageProactive       = "proactive"
	UsageHeavy           = "heavy"
	UsageSpeech          = "speech"
	UsageListen          = "listen"
	followUpWindow       = 10 * time.Minute
	sameAnswerWindow     = 2 * time.Minute
	proactiveWindow      = time.Hour
	proactivePerQuestion = 3
	speechPerDayFree     = 40
	speechPerDayPaid     = 150
	listenPerDayFree     = 40
	listenPerDayPaid     = 300
	allowedFor           = 30 * time.Second
	paidFor              = time.Minute
	helpersFree          = 1
	helpersPlus          = 3
	helpersPro           = 5
	allowedUsers         = 10000
)

type store interface {
	ActiveSubscriptions(ctx context.Context, userID int64) ([]repo.ActiveSubscriptionsRow, error)
	CountUsageSince(ctx context.Context, arg repo.CountUsageSinceParams) (int64, error)
	AddUsage(ctx context.Context, arg repo.AddUsageParams) error
	LastUsageAt(ctx context.Context, arg repo.LastUsageAtParams) (pgtype.Timestamptz, error)
}

type Service struct {
	store      store
	products   map[string]models.PlanName
	allowances setting.PlanAllowances
	now        func() time.Time
	allowed    *ttlcache.Cache[int64, bool]
	plans      *ttlcache.Cache[int64, models.PlanName]
	verdicts   *ttlcache.Cache[spendKey, verdict]
	agents     *agentBudget
	locks      userLocks
}

func NewService(store store, products map[string]models.PlanName, allowances setting.PlanAllowances) *Service {
	return &Service{
		store:      store,
		products:   products,
		allowances: allowances,
		now:        time.Now,
		allowed:    ttlcache.New[int64, bool](allowedFor, allowedUsers),
		plans:      ttlcache.New[int64, models.PlanName](paidFor, allowedUsers),
		verdicts:   ttlcache.New[spendKey, verdict](verdictFor, verdictEntries),
		agents:     newAgentBudget(),
	}
}

type period struct {
	plan     models.PlanName
	since    time.Time
	resetsAt time.Time
}

func (s *Service) Status(ctx context.Context, userID int64) (models.PlanStatus, error) {
	p, err := s.period(ctx, userID)
	if err != nil {
		return models.PlanStatus{}, err
	}
	allowance := s.allowanceFor(p.plan)
	asked, err := s.count(ctx, userID, usageQuestion, p.since)
	if err != nil {
		return models.PlanStatus{}, err
	}
	status := models.PlanStatus{
		Plan:          p.plan,
		Questions:     allowance.Questions,
		QuestionsLeft: max(0, allowance.Questions-asked),
		ResetsAt:      p.resetsAt,
	}
	if p.plan != models.PlanNameFree {
		return status, nil
	}
	return s.addFreeLimits(ctx, userID, status, p.since)
}

func (s *Service) addFreeLimits(ctx context.Context, userID int64, status models.PlanStatus, since time.Time) (models.PlanStatus, error) {
	today, err := s.count(ctx, userID, usageQuestion, startOfDay(s.now()))
	if err != nil {
		return status, err
	}
	full, err := s.count(ctx, userID, usageFullQuality, since)
	if err != nil {
		return status, err
	}
	status.TodayLeft = min(status.QuestionsLeft, max(0, s.allowances.Free.PerDay-today))
	status.FullQualityLeft = max(0, s.allowances.Free.FullQuality-full)
	return status, nil
}

func (s *Service) Ask(ctx context.Context, userID int64, counted bool) (models.PlanStatus, error) {
	unlock := s.locks.lock(userID)
	defer unlock()
	if !counted {
		return s.proactive(ctx, userID)
	}
	status, err := s.Status(ctx, userID)
	if err != nil {
		return status, err
	}
	if status.Exhausted() {
		return status, ErrLimitReached
	}
	if err := s.add(ctx, userID, usageQuestion); err != nil {
		return status, err
	}
	s.allowed.Put(userID, true)
	s.agents.grant(userID)
	status.QuestionsLeft--
	if !status.Paid() {
		status.TodayLeft--
	}
	return status, nil
}

func (s *Service) canAsk(ctx context.Context, userID int64) error {
	status, err := s.Status(ctx, userID)
	if err == nil && status.Exhausted() {
		err = ErrLimitReached
	}
	return err
}

func (s *Service) proactive(ctx context.Context, userID int64) (models.PlanStatus, error) {
	status, err := s.followUpStatus(ctx, userID)
	if err != nil {
		return status, err
	}
	last, err := s.store.LastUsageAt(ctx, repo.LastUsageAtParams{UserID: userID, Kind: usageQuestion})
	if err != nil {
		return status, fmt.Errorf("last question: %w", err)
	}
	if s.now().Sub(last.Time) > proactiveWindow {
		return status, ErrTooMany
	}
	since, err := s.count(ctx, userID, usageProactive, last.Time)
	if err != nil {
		return status, err
	}
	if since >= proactivePerQuestion {
		return status, ErrTooMany
	}
	return status, s.add(ctx, userID, usageProactive)
}

func (s *Service) Allowed(ctx context.Context, userID int64) error {
	if _, ok := s.allowed.Get(userID); ok {
		return nil
	}
	if _, err := s.followUpStatus(ctx, userID); err != nil {
		return err
	}
	s.allowed.Put(userID, true)
	return nil
}

func dailyLimit(kind string, plan models.PlanName) (int, bool) {
	paid := plan != models.PlanNameFree
	switch kind {
	case UsageSpeech:
		return pick(paid, speechPerDayPaid, speechPerDayFree), true
	case UsageListen:
		return pick(paid, listenPerDayPaid, listenPerDayFree), true
	}
	return 0, false
}

func pick(paid bool, paidLimit, freeLimit int) int {
	if paid {
		return paidLimit
	}
	return freeLimit
}

func (s *Service) Spend(ctx context.Context, userID int64, kind string) error {
	unlock := s.locks.lock(userID)
	defer unlock()
	if err := s.canSpend(ctx, userID, kind); err != nil {
		return err
	}
	return s.add(ctx, userID, kind)
}

func (s *Service) canSpend(ctx context.Context, userID int64, kind string) error {
	if _, err := s.followUpStatus(ctx, userID); err != nil {
		return err
	}
	p, err := s.period(ctx, userID)
	if err != nil {
		return err
	}
	since, limit := p.since, s.allowanceFor(p.plan).Questions
	refusal := ErrTooMany
	if daily, ok := dailyLimit(kind, p.plan); ok {
		since, limit, refusal = startOfDay(s.now()), daily, ErrDailyVoice
	}
	used, err := s.count(ctx, userID, kind, since)
	if err != nil {
		return err
	}
	if used >= limit {
		return refusal
	}
	return nil
}

func (s *Service) Paid(ctx context.Context, userID int64) (bool, error) {
	status, err := s.Status(ctx, userID)
	return status.Paid(), err
}

func (s *Service) planOf(ctx context.Context, userID int64) (models.PlanName, error) {
	if name, ok := s.plans.Get(userID); ok {
		return name, nil
	}
	p, err := s.period(ctx, userID)
	if err != nil {
		return models.PlanNameFree, err
	}
	s.plans.Put(userID, p.plan)
	return p.plan, nil
}

func (s *Service) OnPaidPlan(ctx context.Context, userID int64) (bool, error) {
	name, err := s.planOf(ctx, userID)
	return name != models.PlanNameFree && err == nil, err
}

func (s *Service) HelperAllowance(ctx context.Context, userID int64) (atOnce int, fullReports bool, err error) {
	name, err := s.planOf(ctx, userID)
	switch {
	case err != nil || name == models.PlanNameFree:
		return helpersFree, false, err
	case name == models.PlanNamePlus:
		return helpersPlus, true, nil
	}
	return helpersPro, true, nil
}

func (s *Service) FullQuality(ctx context.Context, userID int64) (bool, error) {
	status, err := s.followUpStatus(ctx, userID)
	if err != nil || status.Paid() {
		return status.Paid(), err
	}
	reused, err := s.usedWithin(ctx, userID, usageFullQuality, sameAnswerWindow)
	if err != nil || reused {
		return reused, err
	}
	if status.FullQualityLeft <= 0 {
		return false, nil
	}
	return true, s.add(ctx, userID, usageFullQuality)
}

func (s *Service) followUpStatus(ctx context.Context, userID int64) (models.PlanStatus, error) {
	status, err := s.Status(ctx, userID)
	if err != nil || !status.Exhausted() {
		return status, err
	}
	asked, err := s.usedWithin(ctx, userID, usageQuestion, followUpWindow)
	if err == nil && !asked {
		err = ErrLimitReached
	}
	return status, err
}

func (s *Service) usedWithin(ctx context.Context, userID int64, kind string, window time.Duration) (bool, error) {
	n, err := s.count(ctx, userID, kind, s.now().Add(-window))
	return n > 0, err
}

func (s *Service) period(ctx context.Context, userID int64) (period, error) {
	subs, err := s.store.ActiveSubscriptions(ctx, userID)
	if err != nil {
		return period{}, fmt.Errorf("active subscriptions: %w", err)
	}
	for _, sub := range subs {
		if plan, ok := s.products[sub.ProductID]; ok {
			return paidPeriod(plan, sub), nil
		}
	}
	monthStart := startOfMonth(s.now())
	return period{plan: models.PlanNameFree, since: monthStart, resetsAt: monthStart.AddDate(0, 1, 0)}, nil
}

func paidPeriod(plan models.PlanName, sub repo.ActiveSubscriptionsRow) period {
	since := sub.CreatedAt.Time
	if sub.PreviousBillingDate.Valid {
		since = sub.PreviousBillingDate.Time
	}
	resetsAt := since.AddDate(0, 1, 0)
	if sub.NextBillingDate.Valid {
		resetsAt = sub.NextBillingDate.Time
	}
	return period{plan: plan, since: since, resetsAt: resetsAt}
}

func (s *Service) allowanceFor(plan models.PlanName) setting.PlanAllowance {
	switch plan {
	case models.PlanNamePlus:
		return s.allowances.Plus
	case models.PlanNamePro:
		return s.allowances.Pro
	}
	return s.allowances.Free
}

func (s *Service) count(ctx context.Context, userID int64, kind string, since time.Time) (int, error) {
	n, err := s.store.CountUsageSince(ctx, repo.CountUsageSinceParams{
		UserID:    userID,
		Kind:      kind,
		CreatedAt: pgtype.Timestamptz{Time: since, Valid: true},
	})
	if err != nil {
		return 0, fmt.Errorf("count %s usage: %w", kind, err)
	}
	return int(n), nil
}

func (s *Service) add(ctx context.Context, userID int64, kind string) error {
	if err := s.store.AddUsage(ctx, repo.AddUsageParams{UserID: userID, Kind: kind}); err != nil {
		return fmt.Errorf("add %s usage: %w", kind, err)
	}
	return nil
}

func startOfDay(t time.Time) time.Time {
	t = t.UTC()
	return time.Date(t.Year(), t.Month(), t.Day(), 0, 0, 0, 0, time.UTC)
}

func startOfMonth(t time.Time) time.Time {
	t = t.UTC()
	return time.Date(t.Year(), t.Month(), 1, 0, 0, 0, 0, time.UTC)
}
