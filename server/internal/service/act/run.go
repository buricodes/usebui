package act

import (
	"math/rand/v2"
	"time"

	"server-bui/global"
	"server-bui/internal/models"
	"server-bui/internal/prompt"
	"server-bui/internal/service/brain"
	"server-bui/pkg/apperr"
)

type run struct {
	start        time.Time
	req          models.ActRequest
	view         view
	out          *serialOut
	voice        *voice
	steps        int
	sawNext      bool
	sawDone      bool
	sawTarget    bool
	saidAnything bool
	lines        int
	newGoal      string
	summary      string
	memo         memoryActions
	helpers      helperActions
	firstTokenMs int64
	firstStepMs  int64
	kinds        map[models.ActKind]int
}

func (r *run) elapsedMs() int64 {
	return time.Since(r.start).Milliseconds()
}

func (r *run) logStart(brainName string, blocks int) {
	global.Logger.Info("act start",
		"round", r.req.Round,
		"brain", brainName,
		"promptVersion", prompt.ActPromptVersion,
		"refs", countRefs(r.req.Context.Tree),
		"screenshotBytes", len(r.req.Screenshot)*3/4,
		"shotWidth", r.req.ShotWidth,
		"shotHeight", r.req.ShotHeight,
		"contentBlocks", blocks,
		"tabs", len(r.req.Tabs),
		"gestures", len(r.req.Gestures),
		"doneSteps", len(r.req.Done),
		global.UserText("steer", r.req.Steer),
		global.UserText("transcript", r.req.Transcript),
		global.UserText("goal", r.req.Goal),
		global.UserText("page", r.req.Context.Title),
		global.UserText("spokenActivity", prompt.FormatSpokenActivity(r.req.Activity)),
	)
}

func (r *run) onText(parser *lineParser) func(string) {
	return func(delta string) {
		if r.firstTokenMs < 0 {
			r.firstTokenMs = r.elapsedMs()
			global.Logger.Info("act first token", "elapsedMs", r.firstTokenMs)
		}
		parser.Write(delta)
	}
}

func (r *run) onObject(object fields) {
	r.lines++
	goal := object.text("goal")
	if goal != "" {
		r.newGoal = goal
		global.Logger.Info("act goal changed", "elapsedMs", r.elapsedMs(), global.UserText("goal", goal))
	}
	if r.memo.handle(object) {
		return
	}
	step, ok := r.helpers.step(object)
	if !ok {
		step, ok = stepFrom(object, r.view)
	}
	if !ok && goal == "" {
		global.Logger.Info("act line skipped", "keys", len(object))
	}
	if !ok {
		return
	}
	if step.Kind == models.ActKindHelper && step.Value != "" && !r.saidAnything {
		r.emit(models.ActStep{Kind: models.ActKindSay, Text: helperStartLine()})
		global.Logger.Info("act helper started without a say, said a line for it")
	}
	if r.endsUnheard(step) {
		r.emit(models.ActStep{Kind: models.ActKindSay, Text: unheardLine()})
		global.Logger.Warn("act done without a say after the user spoke, said a line for it", global.UserText("summary", step.Text))
	}
	r.emit(step)
}

func (r *run) endsUnheard(step models.ActStep) bool {
	userSpoke := r.req.Transcript != "" || r.req.Steer != ""
	return step.Kind == models.ActKindDone && userSpoke && !r.saidAnything && r.kinds[models.ActKindHelper] == 0
}

var unheardLines = []string{
	"Sorry, my words got lost there. Could you say that once more?",
	"Oops, I didn't get that out. Say it again for me?",
}

func unheardLine() string {
	return unheardLines[rand.IntN(len(unheardLines))]
}

// Helpers take a while, so the user always hears that one started. Bui is asked to say it in
// its own words; these cover the rounds where it forgets.
var helperStartLines = []string{
	"Let me dig into that properly. I'll tell you what I find.",
	"Good one, let me look into it. I'll shout when I have it.",
	"Give me a moment to dig into that. I'll tell you when I know.",
}

func helperStartLine() string {
	return helperStartLines[rand.IntN(len(helperStartLines))]
}

func (r *run) emit(step models.ActStep) {
	step.Index = r.steps
	r.steps++
	if r.firstStepMs < 0 {
		r.firstStepMs = r.elapsedMs()
	}
	r.track(step)
	global.Logger.Info("act step",
		"elapsedMs", r.elapsedMs(),
		"index", step.Index,
		"kind", step.Kind,
		"ref", step.Ref,
		"key", step.Key,
		"dy", step.Dy,
		"x", step.X,
		"y", step.Y,
		"toRef", step.ToRef,
		"toX", step.ToX,
		"toY", step.ToY,
		"count", step.Count,
		"right", step.Right,
		global.UserText("text", step.Text),
		global.UserText("value", step.Value),
		global.UserText("url", step.URL),
	)
	r.out.Emit(models.ActEventNameStep, step)
	if step.Kind == models.ActKindSay {
		r.voice.speak(step.Index, step.Text)
	}
}

func (r *run) track(step models.ActStep) {
	if r.kinds == nil {
		r.kinds = map[models.ActKind]int{}
	}
	r.kinds[step.Kind]++
	switch step.Kind {
	case models.ActKindNext:
		r.sawNext = true
	case models.ActKindDone:
		r.sawDone = true
		r.summary = step.Text
	case models.ActKindTarget:
		r.sawTarget = true
	case models.ActKindSay:
		r.saidAnything = true
	}
}

func (r *run) failed(err error) {
	e := apperr.Classify(err)
	if e.Reason == apperr.ReasonCancelled {
		global.Logger.Info("act cancelled", "elapsedMs", r.elapsedMs(), "steps", r.steps)
		return
	}
	global.Logger.Error("act failed", "elapsedMs", r.elapsedMs(), "reason", e.Reason, "steps", r.steps, "error", err.Error())
	r.out.Emit(models.ActEventNameError, models.ActError{Stage: models.ErrorStageLLM, Message: e.Message})
}

func (r *run) finish(result brain.Result) bool {
	end := models.ActEnd{
		Next:         r.sawNext && !r.sawDone,
		Goal:         r.goal(),
		Summary:      r.summary,
		Steps:        r.steps,
		FirstTokenMs: r.firstTokenMs,
		TotalMs:      r.elapsedMs(),
	}
	if r.steps == 0 {
		global.Logger.Warn("act reply had no steps", global.UserPreview("reply", result.Text, 300))
	}
	global.Logger.Info("act done",
		"steps", end.Steps,
		"next", end.Next,
		"firstTokenMs", end.FirstTokenMs,
		"firstStepMs", r.firstStepMs,
		"totalMs", end.TotalMs,
		"modelMs", result.ModelMs,
		"warm", result.Warm,
		"inputTokens", result.InputTokens,
		"outputTokens", result.OutputTokens,
		"model", result.Model,
		"costUsd", result.CostUSD,
	)
	r.out.Emit(models.ActEventNameEnd, end)
	return end.Next
}

func (r *run) goal() string {
	if r.newGoal != "" {
		return r.newGoal
	}
	if r.req.Goal != "" {
		return r.req.Goal
	}
	return r.req.Transcript
}

func countRefs(node models.ContextNode) int {
	count := 0
	if node.Ref != "" {
		count = 1
	}
	for _, child := range node.Children {
		count += countRefs(child)
	}
	return count
}
