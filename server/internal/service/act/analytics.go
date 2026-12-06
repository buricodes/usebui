package act

import (
	"context"
	"strings"

	"server-bui/internal/prompt"
	"server-bui/internal/service/brain"
	"server-bui/pkg/analytics"
	"server-bui/pkg/apperr"
)

const (
	outcomeDone       = "done"
	outcomeContinues  = "continues"
	outcomeFailed     = "failed"
	outcomeCancelled  = "cancelled"
	outcomeRoundLimit = "round_limit"
)

func (r *run) reportQuestion(ctx context.Context) {
	if r.req.Round != 0 {
		return
	}
	analytics.Capture(ctx, "question_asked", analytics.Props{
		"site":           analytics.SiteOf(r.req.Context.URL),
		"words":          len(strings.Fields(r.req.Transcript)),
		"pointed":        len(r.req.Gestures) > 0,
		"has_screenshot": r.req.Screenshot != "",
		"open_tabs":      len(r.req.Tabs),
		"os":             string(r.req.Device),
	})
}

func (r *run) reportRound(ctx context.Context, brainName string, result brain.Result, outcome string, err error) {
	props := analytics.Props{
		"round":          r.req.Round,
		"outcome":        outcome,
		"site":           analytics.SiteOf(r.req.Context.URL),
		"steps":          r.steps,
		"total_ms":       r.elapsedMs(),
		"first_token_ms": r.firstTokenMs,
		"first_step_ms":  r.firstStepMs,
		"model_ms":       result.ModelMs,
		"cost_usd":       result.CostUSD,
		"input_tokens":   result.InputTokens,
		"output_tokens":  result.OutputTokens,
		"model":          result.Model,
		"brain":          brainName,
		"prompt_version": prompt.ActPromptVersion,
	}
	for kind, count := range r.kinds {
		props["kind_"+string(kind)] = count
	}
	if err != nil {
		props["error_reason"] = string(apperr.Classify(err).Reason)
	}
	analytics.Capture(ctx, "act_round_finished", props)
}

func roundOutcome(next bool) string {
	if next {
		return outcomeContinues
	}
	return outcomeDone
}

func failureOutcome(err error) string {
	if apperr.Classify(err).Reason == apperr.ReasonCancelled {
		return outcomeCancelled
	}
	return outcomeFailed
}
