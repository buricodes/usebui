package plan

import (
	"context"
	"errors"
	"sync"
)

var ErrTaskStepsUsed = errors.New("plan: this task has used all its steps")

const (
	agentStepsPerQuestion = 80
	agentStepsBank        = 240
	agentStepsUnseen      = 30
	agentBudgetUsers      = 50000
)

type agentBudget struct {
	mu   sync.Mutex
	left map[int64]int
}

func newAgentBudget() *agentBudget {
	return &agentBudget{left: map[int64]int{}}
}

func (b *agentBudget) grant(userID int64) {
	b.mu.Lock()
	defer b.mu.Unlock()
	if _, seen := b.left[userID]; !seen && len(b.left) >= agentBudgetUsers {
		b.left = map[int64]int{}
	}
	b.left[userID] = min(b.left[userID]+agentStepsPerQuestion, agentStepsBank)
}

func (b *agentBudget) take(userID int64) bool {
	b.mu.Lock()
	defer b.mu.Unlock()
	left, seen := b.left[userID]
	if !seen {
		left = agentStepsUnseen
	}
	if left <= 0 {
		b.left[userID] = 0
		return false
	}
	b.left[userID] = left - 1
	return true
}

func (s *Service) AgentStep(ctx context.Context, userID int64) error {
	if err := s.allowedAhead(ctx, userID); err != nil {
		return err
	}
	if !s.agents.take(userID) {
		return ErrTaskStepsUsed
	}
	return nil
}

type userLocks struct {
	locks sync.Map
}

func (l *userLocks) lock(userID int64) func() {
	value, _ := l.locks.LoadOrStore(userID, &sync.Mutex{})
	mu := value.(*sync.Mutex)
	mu.Lock()
	return mu.Unlock
}
