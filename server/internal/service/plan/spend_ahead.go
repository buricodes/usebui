package plan

import (
	"context"
	"errors"
	"time"

	"server-bui/global"
)

const (
	verdictFor     = 10 * time.Minute
	behindTimeout  = 15 * time.Second
	verdictEntries = 10000
	checkAllowed   = "allowed"
	checkQuestion  = "question"
)

type spendKey struct {
	userID int64
	kind   string
}

type verdict struct {
	refusal error
}

type aheadCheck struct {
	key     spendKey
	run     func(context.Context) error
	recheck func(context.Context) error
}

func (s *Service) SpendAhead(ctx context.Context, userID int64, kind string) error {
	return s.checkAhead(ctx, aheadCheck{
		key:     spendKey{userID: userID, kind: kind},
		run:     func(ctx context.Context) error { return s.Spend(ctx, userID, kind) },
		recheck: func(ctx context.Context) error { return s.canSpend(ctx, userID, kind) },
	})
}

func (s *Service) QuestionAhead(ctx context.Context, userID int64) error {
	return s.checkAhead(ctx, aheadCheck{
		key: spendKey{userID: userID, kind: checkQuestion},
		run: func(ctx context.Context) error {
			_, err := s.Ask(ctx, userID, true)
			return err
		},
		recheck: func(ctx context.Context) error { return s.canAsk(ctx, userID) },
	})
}

func (s *Service) allowedAhead(ctx context.Context, userID int64) error {
	allowed := func(ctx context.Context) error { return s.Allowed(ctx, userID) }
	return s.checkAhead(ctx, aheadCheck{
		key:     spendKey{userID: userID, kind: checkAllowed},
		run:     allowed,
		recheck: allowed,
	})
}

func (s *Service) checkAhead(ctx context.Context, check aheadCheck) error {
	known, ok := s.verdicts.Get(check.key)
	if !ok {
		err := check.run(ctx)
		s.remember(check.key, err)
		return err
	}
	if known.refusal == nil {
		go s.checkBehind(check.key, check.run)
	} else {
		go s.checkBehind(check.key, check.recheck)
	}
	return known.refusal
}

func (s *Service) checkBehind(key spendKey, run func(context.Context) error) {
	ctx, cancel := context.WithTimeout(context.Background(), behindTimeout)
	defer cancel()
	err := run(ctx)
	s.remember(key, err)
	if err != nil && !isRefusal(err) {
		global.Logger.Warn("plan check in the background failed", "kind", key.kind, "error", err.Error())
	}
}

func (s *Service) remember(key spendKey, err error) {
	switch {
	case err == nil:
		s.verdicts.Put(key, verdict{})
	case isRefusal(err):
		s.verdicts.Put(key, verdict{refusal: err})
	default:
		s.verdicts.Delete(key)
	}
}

func isRefusal(err error) bool {
	return errors.Is(err, ErrDailyVoice) || errors.Is(err, ErrTooMany) || errors.Is(err, ErrLimitReached)
}
