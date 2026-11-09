package ai

import (
	"encoding/json"
	"fmt"
	"math/rand/v2"
	"os"
	"path/filepath"
	"regexp"
	"sort"
	"strings"
	"sync"
	"time"

	"server-bui/global"
	"server-bui/internal/models"
	"server-bui/pkg/ttlcache"
)

var unsafeTraceName = regexp.MustCompile(`[^A-Za-z0-9_-]`)

const (
	traceStepsTTL        = 2 * time.Hour
	traceStepsMaxEntries = 512
)

type jevTracer struct {
	mu    sync.Mutex
	dir   string
	steps *ttlcache.Cache[string, int]
}

func newJevTracer(dir string) *jevTracer {
	return &jevTracer{dir: dir, steps: ttlcache.New[string, int](traceStepsTTL, traceStepsMaxEntries)}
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
	step, _ := t.steps.Get(taskID)
	step++
	t.steps.Put(taskID, step)
	return step
}

func (s *JevService) TraceEvent(taskID, event, text string) {
	if s.tracer == nil || taskID == "" {
		return
	}
	s.tracer.write(taskID, fmt.Sprintf("\n----- %s · %s -----\n%s\n", strings.ToUpper(event), time.Now().Format("15:04:05.000"), strings.TrimSpace(text)))
}

func formatDistribution(probabilities map[string]float64, labels map[string]string, limit int) string {
	ranked := rankChoices(probabilities, labels, limit)
	lines := make([]string, 0, len(ranked)+1)
	for _, choice := range ranked {
		lines = append(lines, formatRankedChoice(choice))
	}
	if extra := len(probabilities) - len(ranked); extra > 0 {
		lines = append(lines, fmt.Sprintf("    … %d more", extra))
	}
	return strings.Join(lines, "\n")
}

func formatRankedChoice(choice models.RankedChoice) string {
	if choice.Label == "" {
		return fmt.Sprintf("    %.3f  %s", choice.Probability, choice.ID)
	}
	return fmt.Sprintf("    %.3f  %s %s", choice.Probability, choice.ID, choice.Label)
}

func (s *JevService) traceDecide(req models.DecideRequest, state string, answers map[string]jevAnswer, labels map[string]string, result models.DecideResult, firstTarget []models.RankedChoice, nav *navigatorOutcome) {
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
				fmt.Fprintf(&b, "target: %s (confidence %.2f), top 10:\n%s\n", a.Choice, a.Confidence, formatDistribution(a.Probabilities, labels, decideRankingSize))
			} else {
				fmt.Fprintf(&b, "%s: %s (confidence %.2f)\n%s\n", name, a.Choice, a.Confidence, formatDistribution(a.Probabilities, nil, 8))
			}
		}
	}

	if result.Stage != "" {
		fmt.Fprintf(&b, "\n--- SECOND LOOK, %s STAGE ---\n", strings.ToUpper(result.Stage))
		fmt.Fprintf(&b, "first target was %s, replaced by %s\n", topID(firstTarget), result.Target)
		for _, choice := range result.TargetRanking {
			b.WriteString(formatRankedChoice(choice) + "\n")
		}
	}

	writeNavigatorTrace(&b, req, nav)

	fmt.Fprintf(&b, "\n--- DECISION SENT TO BUI (from %s) ---\naction=%s target=%s goalDone=%.2f lastStepOk=%.2f stuck=%.2f blocker=%s expected=%s multipleItems=%.2f itemCount=%s\n",
		result.Source, result.Action, result.Target, result.GoalDone, result.LastStepOk, result.StuckProbability, result.Blocker, result.Expected, result.MultipleItems, result.ItemCount)
	if result.Key != "" {
		fmt.Fprintf(&b, "key=%s\n", result.Key)
	}
	fmt.Fprintf(&b, "jev %d ms · %d input tokens · $%.6f\n", result.LatencyMs, result.InputTokens, result.CostUSD)
	s.tracer.write(req.TaskID, b.String())
}

func writeNavigatorTrace(b *strings.Builder, req models.DecideRequest, nav *navigatorOutcome) {
	if nav == nil {
		return
	}
	fmt.Fprintf(b, "\n--- NAVIGATOR (%d ms) ---\n", nav.latencyMs)
	fmt.Fprintf(b, "history sent: %d steps · plan sent: %v · needs look: %q\n", len(req.History), req.Plan, req.NeedsLook)
	if nav.err != nil {
		fmt.Fprintf(b, "not used: %s\n", nav.err.Error())
		return
	}
	a := nav.answer
	fmt.Fprintf(b, "last step: %s\nmemory: %s\nplan: %s\nnext: %s %s %s · %s\n", a.LastStep, a.Memory, strings.Join(a.Plan, " > "), a.Next.Action, a.Next.Target, a.Next.Key, a.Next.Reason)
	fmt.Fprintf(b, "recipes sent: %d · following: %q\n", len(req.Recipes), a.RecipeUsed)
	if a.Recipe.Task != "" {
		fmt.Fprintf(b, "recipe written: %s: %s\n", a.Recipe.Task, strings.Join(a.Recipe.Steps, " → "))
	}
}

func topID(ranking []models.RankedChoice) string {
	if len(ranking) == 0 {
		return "(none)"
	}
	return ranking[0].ID + " " + ranking[0].Label
}

func newTracerIf(enabled bool) *jevTracer {
	if !enabled {
		return nil
	}
	return newJevTracer(filepath.Join(global.Config.Logging.Dir, "jev-traces"))
}

const decideFixtureVersion = 2

func (s *JevService) saveDecideFixture(req models.DecideRequest, state string, questions map[string]jevQuestion, parsed jevResponse, result models.DecideResult) {
	if s.tracer == nil {
		return
	}
	dir := filepath.Join(global.Config.Logging.Dir, "decide-fixtures")
	if err := os.MkdirAll(dir, 0o755); err != nil {
		global.Logger.Warn("decide fixture dir failed", "error", err.Error())
		return
	}
	payload, err := json.MarshalIndent(map[string]any{
		"version":   decideFixtureVersion,
		"savedAt":   time.Now().Format(time.RFC3339Nano),
		"model":     s.model,
		"request":   req,
		"state":     state,
		"questions": questions,
		"answers":   parsed.Answers,
		"result":    result,
	}, "", "  ")
	if err != nil {
		return
	}
	path := filepath.Join(dir, fmt.Sprintf("%s-%04d.json", time.Now().Format("20060102-150405.000"), rand.IntN(10000)))
	if err := os.WriteFile(path, payload, 0o644); err != nil {
		global.Logger.Warn("decide fixture write failed", "error", err.Error())
	}
}
