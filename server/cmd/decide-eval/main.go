package main

import (
	"context"
	"encoding/json"
	"flag"
	"fmt"
	"log"
	"os"
	"path/filepath"
	"regexp"
	"slices"
	"sort"
	"strings"
	"sync"
	"time"

	"server-bui/global"
	"server-bui/internal/initialize"
	"server-bui/internal/models"
	"server-bui/internal/service/ai"
	"server-bui/pkg/utils"
)

type expectation struct {
	Actions       []string `json:"actions"`
	TargetLabels  []string `json:"targetLabels,omitempty"`
	TargetPattern string   `json:"targetPattern,omitempty"`
	RejectPattern string   `json:"rejectPattern,omitempty"`
	target        *regexp.Regexp
	reject        *regexp.Regexp
}

type evalCase struct {
	Name         string      `json:"name"`
	ReviewCase   int         `json:"reviewCase"`
	Fixture      string      `json:"fixture"`
	SelectedRefs []string    `json:"selectedRefs,omitempty"`
	FocusRefs    []string    `json:"focusRefs,omitempty"`
	Goal         string      `json:"goal,omitempty"`
	Expect       expectation `json:"expect"`
	Note         string      `json:"note,omitempty"`
}

type caseFile struct {
	Skipped []struct {
		ReviewCase int    `json:"reviewCase"`
		Reason     string `json:"reason"`
	} `json:"skipped"`
	Cases []evalCase `json:"cases"`
}

type fixtureFile struct {
	Version   int                        `json:"version"`
	Request   *models.DecideRequest      `json:"request"`
	State     string                     `json:"state"`
	Questions map[string]json.RawMessage `json:"questions"`
}

type runResult struct {
	Action      string  `json:"action"`
	Target      string  `json:"target"`
	Label       string  `json:"label"`
	Probability float64 `json:"probability"`
	Margin      float64 `json:"margin"`
	GoalDone    float64 `json:"goalDone"`
	Stage       string  `json:"stage,omitempty"`
	Passed      bool    `json:"passed"`
	CostUSD     float64 `json:"costUsd"`
	Error       string  `json:"error,omitempty"`
}

type caseResult struct {
	Name       string      `json:"name"`
	ReviewCase int         `json:"reviewCase"`
	Status     string      `json:"status"`
	Passes     int         `json:"passes"`
	Runs       []runResult `json:"runs"`
	Note       string      `json:"note,omitempty"`
}

const (
	statusPass     = "PASS"
	statusFail     = "FAIL"
	statusNoOption = "NO OPTION"
	statusError    = "ERROR"
	doneGoalScore  = 0.85
	charsPerToken  = 3.7
	jevUSDPerToken = 0.042 / 1e6
	noTarget       = "none"
)

func main() {
	casesPath := flag.String("cases", "logs/decide-eval/cases.json", "case definitions")
	fixtureDir := flag.String("fixtures", "logs/decide-fixtures", "saved /decide requests")
	runs := flag.Int("runs", 3, "Jev calls per case")
	parallel := flag.Int("parallel", 4, "cases run at once")
	only := flag.String("only", "", "run only cases whose name contains this")
	dry := flag.Bool("dry", false, "check cases and estimate cost without calling Jev")
	navigatorMode := flag.String("navigator", "", "navigator mode for this run: off or always (default from config)")
	flag.Parse()

	utils.LoadDotEnv(".env")
	initialize.LoadConfig("config/config.yaml")
	initialize.LoadLogger()
	global.Config.Jev.Trace = false
	if *navigatorMode != "" {
		global.Config.Navigator.Mode = *navigatorMode
	}
	jev := initialize.Jev()

	var file caseFile
	raw, err := os.ReadFile(*casesPath)
	if err != nil {
		log.Fatalf("reading cases: %v", err)
	}
	if err := json.Unmarshal(raw, &file); err != nil {
		log.Fatalf("parsing cases: %v", err)
	}

	var selected []evalCase
	for _, c := range file.Cases {
		c.Expect.compile()
		if *only == "" || strings.Contains(c.Name, *only) {
			selected = append(selected, c)
		}
	}

	results := make([]caseResult, len(selected))
	var stateChars int
	var mu sync.Mutex
	sem := make(chan struct{}, *parallel)
	var wg sync.WaitGroup
	for i, c := range selected {
		wg.Add(1)
		go func(i int, c evalCase) {
			defer wg.Done()
			sem <- struct{}{}
			defer func() { <-sem }()
			result, chars := runCase(jev, c, filepath.Join(*fixtureDir, c.Fixture), *runs, *dry)
			mu.Lock()
			stateChars += chars
			mu.Unlock()
			results[i] = result
		}(i, c)
	}
	wg.Wait()

	printReport(results, file, *runs, *dry, stateChars)
	if !*dry {
		saveResults(results, filepath.Dir(*casesPath))
	}
}

func runCase(jev *ai.JevService, c evalCase, path string, runs int, dry bool) (caseResult, int) {
	result := caseResult{Name: c.Name, ReviewCase: c.ReviewCase, Note: c.Note}
	fixture, err := loadFixture(path)
	if err != nil {
		result.Status = statusError
		result.Runs = []runResult{{Error: err.Error()}}
		return result, 0
	}
	labels := fixture.labels()
	if !hasOption(c.Expect, labels) {
		result.Status = statusNoOption
		return result, len(fixture.State)
	}
	if dry {
		result.Status = "READY"
		return result, len(fixture.State) * runs
	}

	for run := 0; run < runs; run++ {
		decision, err := fixture.replay(context.Background(), jev, c)
		if err != nil {
			result.Runs = append(result.Runs, runResult{Error: err.Error()})
			continue
		}
		r := describeRun(decision, labels)
		r.Passed = matches(c.Expect, r)
		if r.Passed {
			result.Passes++
		}
		result.Runs = append(result.Runs, r)
	}

	switch {
	case len(result.Runs) > 0 && result.Runs[0].Error != "" && result.Passes == 0:
		result.Status = statusError
	case result.Passes*2 > runs:
		result.Status = statusPass
	default:
		result.Status = statusFail
	}
	return result, len(fixture.State) * runs
}

func loadFixture(path string) (fixtureFile, error) {
	var f fixtureFile
	raw, err := os.ReadFile(path)
	if err != nil {
		return f, err
	}
	err = json.Unmarshal(raw, &f)
	return f, err
}

func (f fixtureFile) labels() map[string]string {
	labels := map[string]string{}
	var target struct {
		Criteria map[string]string `json:"criteria"`
	}
	if raw, ok := f.Questions["target"]; ok {
		json.Unmarshal(raw, &target)
	}
	for ref, label := range target.Criteria {
		if ref != noTarget {
			labels[ref] = label
		}
	}
	return labels
}

func (f fixtureFile) replay(ctx context.Context, jev *ai.JevService, c evalCase) (models.DecideResult, error) {
	selectedRefs := c.SelectedRefs
	if f.Version >= 2 && f.Request != nil {
		req := *f.Request
		if selectedRefs != nil {
			req.SelectedRefs = selectedRefs
		}
		if c.FocusRefs != nil {
			req.FocusRefs = c.FocusRefs
		}
		if c.Goal != "" {
			req.UserRequest = c.Goal
		}
		return jev.ReplayRequest(ctx, req)
	}
	labels := f.labels()
	refs := make([]string, 0, len(labels))
	for ref := range labels {
		refs = append(refs, ref)
	}
	sort.Strings(refs)
	candidates := make([]ai.ReplayCandidate, 0, len(refs))
	for _, ref := range refs {
		candidates = append(candidates, ai.ReplayCandidate{Ref: ref, Label: labels[ref]})
	}
	lastAction := strings.Contains(f.State, "Previous action taken:")
	return jev.Replay(ctx, f.State, candidates, lastAction, selectedRefs)
}

func describeRun(decision models.DecideResult, labels map[string]string) runResult {
	r := runResult{
		Action:   string(decision.Action),
		Target:   decision.Target,
		Label:    labels[decision.Target],
		GoalDone: decision.GoalDone,
		Stage:    decision.Stage,
		CostUSD:  decision.CostUSD,
	}
	if r.Label == "" && len(decision.TargetRanking) > 0 {
		r.Label = decision.TargetRanking[0].Label
	}
	if decision.Source == models.DecideSourceNavigator {
		r.Stage = "nav"
	}
	r.Probability, r.Margin = decision.TargetMargin()
	return r
}

func (e *expectation) compile() {
	if e.TargetPattern != "" {
		e.target = regexp.MustCompile(e.TargetPattern)
	}
	if e.RejectPattern != "" {
		e.reject = regexp.MustCompile(e.RejectPattern)
	}
}

func expectsDone(e expectation) bool {
	return len(e.Actions) == 1 && e.Actions[0] == "done"
}

func matches(e expectation, r runResult) bool {
	if expectsDone(e) {
		return r.Action == "done" || r.GoalDone >= doneGoalScore
	}
	actionOk := false
	for _, action := range e.Actions {
		if action == r.Action {
			actionOk = true
		}
	}
	return actionOk && (backsOut(r.Action) || labelMatches(e, r.Label))
}

func backsOut(action string) bool {
	return action == "back" || action == "press"
}

func labelMatches(e expectation, label string) bool {
	if label == "" {
		return false
	}
	if e.reject != nil && e.reject.MatchString(label) {
		return false
	}
	for _, want := range e.TargetLabels {
		if want == label {
			return true
		}
	}
	if e.target != nil {
		return e.target.MatchString(label)
	}
	return len(e.TargetLabels) == 0
}

func hasOption(e expectation, labels map[string]string) bool {
	if expectsDone(e) || slices.ContainsFunc(e.Actions, backsOut) {
		return true
	}
	for _, label := range labels {
		if labelMatches(e, label) {
			return true
		}
	}
	return false
}

func printReport(results []caseResult, file caseFile, runs int, dry bool, stateChars int) {
	counts := map[string]int{}
	var cost float64
	fmt.Printf("\n%-34s %-6s %-9s %-5s %s\n", "case", "review", "status", "runs", "what Jev chose (probability, margin)")
	for _, r := range results {
		counts[r.Status]++
		picks := make([]string, 0, len(r.Runs))
		for _, run := range r.Runs {
			cost += run.CostUSD
			if run.Error != "" {
				picks = append(picks, "error: "+utils.Truncate(run.Error, 60))
				continue
			}
			mark := "✗"
			if run.Passed {
				mark = "✓"
			}
			stage := ""
			if run.Stage != "" {
				stage = " [" + run.Stage + "]"
			}
			picks = append(picks, fmt.Sprintf("%s %s %s %.2f/%.2f done %.2f%s", mark, run.Action, utils.Truncate(run.Label, 42), run.Probability, run.Margin, run.GoalDone, stage))
		}
		passes := ""
		if len(r.Runs) > 0 {
			passes = fmt.Sprintf("%d/%d", r.Passes, runs)
		}
		fmt.Printf("%-34s %-6d %-9s %-5s %s\n", utils.Truncate(r.Name, 34), r.ReviewCase, r.Status, passes, strings.Join(picks, " | "))
	}
	fmt.Println()
	for _, s := range file.Skipped {
		fmt.Printf("skipped review case %d: %s\n", s.ReviewCase, s.Reason)
	}
	fmt.Printf("\n%d cases: %d pass, %d fail, %d no option in the page map, %d error\n",
		len(results), counts[statusPass], counts[statusFail], counts[statusNoOption], counts[statusError])
	if dry {
		tokens := float64(stateChars) / charsPerToken
		fmt.Printf("dry run: about %.0f input tokens, $%.3f to $%.3f (the high end if every call takes a second look)\n",
			tokens, tokens*jevUSDPerToken, 2*tokens*jevUSDPerToken)
		return
	}
	fmt.Printf("Jev cost this run: $%.4f\n", cost)
}

func saveResults(results []caseResult, dir string) {
	payload, err := json.MarshalIndent(map[string]any{"savedAt": time.Now().Format(time.RFC3339), "results": results}, "", "  ")
	if err != nil {
		return
	}
	path := filepath.Join(dir, "results-"+time.Now().Format("20060102-150405")+".json")
	if err := os.WriteFile(path, payload, 0o644); err != nil {
		log.Printf("saving results: %v", err)
		return
	}
	fmt.Println("results saved to", path)
}
