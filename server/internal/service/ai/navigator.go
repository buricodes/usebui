package ai

import (
	"context"
	"errors"
	"fmt"
	"regexp"
	"strings"
	"time"

	"server-bui/global"
	"server-bui/internal/models"
	"server-bui/internal/prompt"
	"server-bui/pkg/jsonutil"
	"server-bui/pkg/setting"
)

type Navigator struct {
	model *TextModel
}

func NewNavigator(apiKey string, cfg setting.NavigatorSettings) *Navigator {
	if cfg.Mode != setting.NavigatorAlways {
		return nil
	}
	return &Navigator{model: NewTextModel("navigator", apiKey, cfg.AnthropicSettings)}
}

type navigatorNext struct {
	Action string `json:"action"`
	Target string `json:"target"`
	Key    string `json:"key"`
	Reason string `json:"reason"`
}

type navigatorAnswer struct {
	LastStep   string            `json:"lastStep"`
	Memory     string            `json:"memory"`
	Plan       []string          `json:"plan"`
	RecipeUsed string            `json:"recipeUsed"`
	Recipe     models.SiteRecipe `json:"recipe"`
	Next       navigatorNext     `json:"next"`
}

type navigatorOutcome struct {
	answer    navigatorAnswer
	latencyMs int64
	err       error
}

const (
	navigatorCannot    = "cannot"
	navigatorElsewhere = "elsewhere"
	maxPlanSteps       = 6
	maxPlanStepChars   = 300
	maxMemoryChars     = 1500
	maxOnTopRefs       = 40
)

func capRefs(refs []string, limit int) []string {
	if len(refs) > limit {
		return refs[:limit]
	}
	return refs
}

func (n *Navigator) decide(ctx context.Context, req models.DecideRequest, state string, labels map[string]string) navigatorOutcome {
	start := time.Now()
	message := prompt.ComposeNavigatorMessage(prompt.NavigatorInput{
		State:     state,
		History:   req.History,
		Plan:      req.Plan,
		Memory:    req.Memory,
		NeedsLook: req.NeedsLook,
		Selected:  selectedLabels(req.SelectedRefs, labels),
		OnTop:     selectedLabels(capRefs(req.FocusRefs, maxOnTopRefs), labels),
		Recipes:   req.Recipes,
		Later:     req.LaterSteps,
	})
	content, err := n.complete(ctx, message)
	outcome := navigatorOutcome{latencyMs: time.Since(start).Milliseconds(), err: err}
	if err == nil {
		outcome.err = jsonutil.DecodeLenient(content, &outcome.answer)
	}
	return outcome
}

const navigatorAttempts = 2

func (n *Navigator) complete(ctx context.Context, message string) (string, error) {
	var err error
	for attempt := 0; attempt < navigatorAttempts && ctx.Err() == nil; attempt++ {
		var content string
		content, err = n.model.Complete(ctx, prompt.NavigatorSystemInstruction, message, 0, prompt.NavigatorSchema, nil)
		if err == nil {
			return content, nil
		}
		timedOut := errors.Is(err, context.DeadlineExceeded)
		global.Logger.Warn("navigator attempt failed", "attempt", attempt+1, "timedOut", timedOut, "err", err)
		if timedOut {
			break
		}
	}
	return "", err
}

var navigatorTargetless = map[string]bool{"back": true, "done": true, navigatorCannot: true, navigatorElsewhere: true, "scroll": true}

func navigatorProblem(next navigatorNext, labels map[string]string) string {
	if next.Action == "press" && next.Key == "" {
		return "press without a key"
	}
	if navigatorTargetless[next.Action] || (next.Action == "press" && next.Target == "") {
		return ""
	}
	if _, ok := labels[normalizeRef(next.Target)]; !ok {
		return fmt.Sprintf("target %q is not on the page", next.Target)
	}
	return ""
}

func normalizeRef(target string) string {
	target = strings.TrimSpace(target)
	if target == "" || strings.HasPrefix(target, "#") {
		return target
	}
	return "#" + target
}

func mergeNavigator(jev models.DecideResult, answer navigatorAnswer, labels map[string]string) models.DecideResult {
	merged := jev
	next := answer.Next
	merged.Source = models.DecideSourceNavigator
	merged.Plan = trimPlan(answer.Plan)
	merged.Memory = cutRunes(strings.TrimSpace(answer.Memory), maxMemoryChars)
	merged.Note = next.Reason
	merged.RecipeUsed = strings.TrimSpace(answer.RecipeUsed)
	merged.Stage = ""
	switch next.Action {
	case navigatorCannot, navigatorElsewhere:
		merged.Elsewhere = next.Action == navigatorElsewhere
		merged.IsActionable = 0
		merged.Confidence = 0
		merged.TargetConfidence = 0
		merged.TargetRanking = nil
		merged.Target = ""
	case "done":
		merged.Action = models.DecideActionDone
		merged.ActionProbabilities = map[string]float64{"done": 1}
		merged.GoalDone = 1
		merged.GoalProbability = max(merged.GoalProbability, 0.9)
		merged.Confidence = 1
		merged.Recipe = keptRecipe(answer.Recipe)
	default:
		applyNavigatorStep(&merged, next, labels)
	}
	return merged
}

const navigatorStepGoalScore = 0.2

func applyNavigatorStep(merged *models.DecideResult, next navigatorNext, labels map[string]string) {
	target := normalizeRef(next.Target)
	merged.Action = models.DecideAction(next.Action)
	merged.ActionProbabilities = map[string]float64{next.Action: 1}
	merged.Confidence = 1
	merged.IsActionable = max(merged.IsActionable, 0.9)
	merged.GoalDone = min(merged.GoalDone, navigatorStepGoalScore)
	merged.GoalProbability = min(merged.GoalProbability, navigatorStepGoalScore)
	merged.StuckProbability = 0
	merged.Key = models.PressKey(next.Key)
	merged.Target = target
	merged.TargetConfidence = 1
	merged.TargetRanking = nil
	if target != "" {
		merged.TargetRanking = []models.RankedChoice{{ID: target, Label: labels[target], Probability: 1}}
	}
}

func trimPlan(plan []string) []string {
	kept := make([]string, 0, len(plan))
	for _, step := range plan {
		if step = strings.TrimSpace(step); step != "" {
			kept = append(kept, cutRunes(step, maxPlanStepChars))
		}
	}
	if len(kept) > maxPlanSteps {
		kept = kept[:maxPlanSteps]
	}
	return kept
}

func cutRunes(text string, limit int) string {
	runes := []rune(text)
	if len(runes) <= limit {
		return text
	}
	return string(runes[:limit])
}

const (
	maxRecipeStepChars = 120
	maxRecipeTaskChars = 200
)

var personalDetail = regexp.MustCompile(`@|\d{3,}`)

func keptRecipe(recipe models.SiteRecipe) *models.SiteRecipe {
	task := strings.TrimSpace(recipe.Task)
	steps := trimPlan(recipe.Steps)
	if task == "" || len(steps) == 0 || len([]rune(task)) > maxRecipeTaskChars || personalDetail.MatchString(task) {
		return nil
	}
	for _, step := range steps {
		if len([]rune(step)) > maxRecipeStepChars || personalDetail.MatchString(step) {
			return nil
		}
	}
	return &models.SiteRecipe{Task: task, Steps: steps}
}

func selectedLabels(refs []string, labels map[string]string) []string {
	out := make([]string, 0, len(refs))
	for _, ref := range refs {
		if label, ok := labels[normalizeRef(ref)]; ok {
			out = append(out, fmt.Sprintf("%s %s", normalizeRef(ref), label))
		}
	}
	return out
}
