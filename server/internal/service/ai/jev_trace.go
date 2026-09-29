package ai

import (
	"fmt"
	"os"
	"path/filepath"
	"regexp"
	"sort"
	"strings"
	"sync"
	"time"

	"server-bui/global"
	"server-bui/internal/models"
)

var unsafeTraceName = regexp.MustCompile(`[^A-Za-z0-9_-]`)

type jevTracer struct {
	mu    sync.Mutex
	dir   string
	steps map[string]int
}

func newJevTracer(dir string) *jevTracer {
	return &jevTracer{dir: dir, steps: map[string]int{}}
}

func (t *jevTracer) path(taskID string) string {
	name := unsafeTraceName.ReplaceAllString(taskID, "")
	if name == "" {
		name = "no-task"
	}
	return filepath.Join(t.dir, time.Now().Format("20060102")+"-"+name+".log")
}

func (t *jevTracer) write(taskID, text string) {
	t.mu.Lock()
	defer t.mu.Unlock()
	if err := os.MkdirAll(t.dir, 0o755); err != nil {
		global.Logger.Warn("jev trace dir failed", "error", err.Error())
		return
	}
	path := t.path(taskID)
	file, err := os.OpenFile(path, os.O_CREATE|os.O_APPEND|os.O_WRONLY, 0o644)
	if err != nil {
		global.Logger.Warn("jev trace write failed", "error", err.Error())
		return
	}
	defer file.Close()
	_, _ = file.WriteString(text)

	latest := filepath.Join(t.dir, "latest.log")
	_ = os.Remove(latest)
	_ = os.Symlink(filepath.Base(path), latest)
}

func (t *jevTracer) nextStep(taskID string) int {
	t.mu.Lock()
	defer t.mu.Unlock()
	t.steps[taskID]++
	return t.steps[taskID]
}

func (s *JevService) TraceEvent(taskID, event, text string) {
	if s.tracer == nil || taskID == "" {
		return
	}
	s.tracer.write(taskID, fmt.Sprintf("\n----- %s · %s -----\n%s\n", strings.ToUpper(event), time.Now().Format("15:04:05.000"), strings.TrimSpace(text)))
}

func formatDistribution(probabilities map[string]float64, labels map[string]string, limit int) string {
	type entry struct {
		id string
		p  float64
	}
	entries := make([]entry, 0, len(probabilities))
	for id, p := range probabilities {
		entries = append(entries, entry{id, p})
	}
	sort.Slice(entries, func(i, j int) bool { return entries[i].p > entries[j].p })
	var lines []string
	for i, e := range entries {
		if i == limit {
			lines = append(lines, fmt.Sprintf("    … %d more", len(entries)-limit))
			break
		}
		label := e.id
		if l, ok := labels[e.id]; ok {
			label = e.id + " " + l
		}
		lines = append(lines, fmt.Sprintf("    %.3f  %s", e.p, label))
	}
	return strings.Join(lines, "\n")
}

func (s *JevService) traceDecide(req models.DecideRequest, state string, answers map[string]jevAnswer, labels map[string]string, result models.DecideResult, firstTarget []models.RankedChoice) {
	if s.tracer == nil || req.TaskID == "" {
		return
	}
	step := s.tracer.nextStep(req.TaskID)
	var b strings.Builder
	fmt.Fprintf(&b, "\n\n==================== DECIDE %d · %s ====================\n", step, time.Now().Format("15:04:05.000"))
	fmt.Fprintf(&b, "Page: %s (%s)\n", req.Context.Title, req.Context.URL)
	fmt.Fprintf(&b, "User's words: %q\n", req.UserWords)
	fmt.Fprintf(&b, "Goal (Bui's reading): %s\n", req.UserRequest)
	fmt.Fprintf(&b, "Candidates offered: %d · focus scope: %v · already ticked by Bui: %v\n", result.CandidateCount, result.Focused, req.SelectedRefs)

	fmt.Fprintf(&b, "\n--- WHAT JEV SAW (%d characters) ---\n%s\n", len(state), state)

	b.WriteString("\n--- JEV'S ANSWERS ---\n")
	names := make([]string, 0, len(answers))
	for name := range answers {
		names = append(names, name)
	}
	sort.Strings(names)
	for _, name := range names {
		a := answers[name]
		switch a.Type {
		case "noul":
			fmt.Fprintf(&b, "%s: %.3f\n", name, a.Noul)
		case "score":
			fmt.Fprintf(&b, "%s: %.3f (confidence %.2f)\n", name, a.Score, a.Confidence)
		default:
			if name == "target" {
				fmt.Fprintf(&b, "target: %s (confidence %.2f), top 10:\n%s\n", a.Choice, a.Confidence, formatDistribution(a.Probabilities, labels, 10))
			} else {
				fmt.Fprintf(&b, "%s: %s (confidence %.2f)\n%s\n", name, a.Choice, a.Confidence, formatDistribution(a.Probabilities, nil, 8))
			}
		}
	}

	if result.Stage != "" {
		fmt.Fprintf(&b, "\n--- SECOND LOOK, %s STAGE ---\n", strings.ToUpper(result.Stage))
		fmt.Fprintf(&b, "first target was %s, replaced by %s\n", topID(firstTarget), result.Target)
		for i, choice := range result.TargetRanking {
			if i == 10 {
				break
			}
			fmt.Fprintf(&b, "    %.3f  %s %s\n", choice.Probability, choice.ID, choice.Label)
		}
	}

	fmt.Fprintf(&b, "\n--- DECISION SENT TO BUI ---\naction=%s target=%s goalDone=%.2f lastStepOk=%.2f stuck=%.2f blocker=%s expected=%s multipleItems=%.2f itemCount=%s\n",
		result.Action, result.Target, result.GoalDone, result.LastStepOk, result.StuckProbability, result.Blocker, result.Expected, result.MultipleItems, result.ItemCount)
	fmt.Fprintf(&b, "jev %d ms · %d input tokens · $%.6f\n", result.LatencyMs, result.InputTokens, result.CostUSD)
	s.tracer.write(req.TaskID, b.String())
}

func topID(ranking []models.RankedChoice) string {
	if len(ranking) == 0 {
		return "(none)"
	}
	return ranking[0].ID + " " + ranking[0].Label
}
