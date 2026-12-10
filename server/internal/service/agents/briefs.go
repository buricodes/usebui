package agents

import (
	"context"
	"sort"
	"strings"
	"time"

	"server-bui/internal/models"
	"server-bui/internal/prompt"
)

const finishedKept = 30 * time.Minute

type tracked struct {
	userID  int64
	brief   prompt.HelperBrief
	started time.Time
	changed time.Time
}

func (s *Service) StartHelper(ctx context.Context, userID int64, req models.AgentStartRequest) (string, error) {
	job, err := s.Start(ctx, userID, req)
	return job.ID, err
}

func (s *Service) TellHelper(ctx context.Context, userID int64, id, text string) error {
	return s.Tell(ctx, userID, id, text)
}

func (s *Service) StopHelper(ctx context.Context, userID int64, id string) error {
	return s.Cancel(ctx, userID, id)
}

func (s *Service) Helpers(userID int64) []prompt.HelperBrief {
	s.mu.Lock()
	defer s.mu.Unlock()
	var mine []tracked
	for id, entry := range s.briefs {
		if finished(entry.brief.Status) && time.Since(entry.changed) > finishedKept {
			delete(s.briefs, id)
			continue
		}
		if entry.userID == userID {
			mine = append(mine, entry)
		}
	}
	sort.Slice(mine, func(i, j int) bool { return mine[i].started.Before(mine[j].started) })
	briefs := make([]prompt.HelperBrief, len(mine))
	for i, entry := range mine {
		briefs[i] = entry.brief
		briefs[i].Since = time.Since(entry.changed)
	}
	return briefs
}

func (s *Service) track(st *state) {
	brief := prompt.HelperBrief{ID: st.id, Label: st.label, Status: st.status, Now: currentStep(st.plan), Result: firstLine(st.result), Report: afterFirstLine(st.result), Failure: st.failure}
	if st.question != nil {
		brief.Question = st.question.Text
	}
	s.mu.Lock()
	defer s.mu.Unlock()
	entry, ok := s.briefs[st.id]
	if !ok {
		entry = tracked{userID: st.userID, started: time.Now()}
	}
	entry.brief, entry.changed = brief, time.Now()
	s.briefs[st.id] = entry
}

func finished(status models.AgentStatus) bool {
	return status != models.AgentStatusRunning && status != models.AgentStatusWaiting
}

func currentStep(plan []models.AgentPlanStep) string {
	for _, step := range plan {
		if step.Status == models.AgentStepStatusInProgress {
			return step.Step
		}
	}
	return ""
}

func afterFirstLine(text string) string {
	_, rest, _ := strings.Cut(strings.TrimSpace(text), "\n")
	return strings.TrimSpace(rest)
}

func firstLine(text string) string {
	line, _, _ := strings.Cut(strings.TrimSpace(text), "\n")
	return strings.TrimSpace(line)
}
