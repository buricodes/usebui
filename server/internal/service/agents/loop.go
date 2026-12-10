package agents

import (
	"context"
	"errors"
	"sync"
	"sync/atomic"
	"time"

	"server-bui/global"
	"server-bui/internal/models"
	"server-bui/internal/panel"
	"server-bui/internal/prompt"
	"server-bui/internal/service/anthropic"
)

const (
	notesBuffer   = 16
	stopPauseTurn = "pause_turn"
	wrapUpShare   = 0.8
)

type runner struct {
	svc       *Service
	st        *state
	ctx       context.Context
	cancel    context.CancelFunc
	notes     chan string
	answers   chan string
	waiting   atomic.Bool
	byUser    atomic.Bool
	started   time.Time
	waited    time.Duration
	nudgedFor map[string]bool
	calls     sync.Map
	costUSD   float64
}

func newRunner(svc *Service, st *state) *runner {
	ctx, cancel := context.WithCancel(svc.base)
	return &runner{
		svc:       svc,
		st:        st,
		ctx:       ctx,
		cancel:    cancel,
		notes:     make(chan string, notesBuffer),
		answers:   make(chan string, 1),
		started:   time.Now(),
		nudgedFor: map[string]bool{},
	}
}

func (r *runner) tell(text string) {
	if r.waiting.Load() {
		select {
		case r.answers <- text:
			return
		default:
		}
	}
	select {
	case r.notes <- text:
	default:
	}
}

func (r *runner) stop() {
	r.byUser.Store(true)
	r.cancel()
}

func (r *runner) run() {
	defer r.svc.forget(r.st.id)
	if r.st.question != nil && !r.answerPending() {
		return
	}
	for {
		if r.ctx.Err() != nil {
			r.stopped()
			return
		}
		if reason := r.overLimit(); reason != "" {
			r.fail(reason)
			return
		}
		r.nudge()
		r.takeNotes()
		if done := r.round(); done {
			return
		}
	}
}

func (r *runner) round() bool {
	result, err := r.svc.call(r.ctx, r.st.depth, r.st.history, r.webProgress)
	if err != nil {
		if r.ctx.Err() != nil {
			r.stopped()
		} else {
			global.Logger.Warn("agent model call failed", "job", r.st.id, "error", err)
			r.fail("The model call failed, so this stopped. Try again in a moment.")
		}
		return true
	}
	r.addCost(result)
	r.st.history = append(r.st.history, anthropic.Message{Role: "assistant", Content: result.Blocks})
	r.st.steps++
	if result.StopReason == stopPauseTurn {
		r.save()
		return false
	}
	uses := toolUses(result.Blocks)
	if len(uses) == 0 {
		return r.finishUnlessSteered(result.Text)
	}
	if text := leadingText(result.Blocks); text != "" {
		r.emit(models.AgentEvent{Kind: models.AgentEventKindProgress, Text: text})
	}
	return r.useTools(uses)
}

func (r *runner) webProgress(block anthropic.Block) {
	if text, ok := panel.WebActivity(block.Type, block.Start, block.Input); ok {
		r.emit(models.AgentEvent{Kind: models.AgentEventKindProgress, Text: text})
	}
}

func (r *runner) useTools(uses []toolUse) bool {
	var results []anthropic.ContentBlock
	var ask *storedQuestion
	for _, use := range uses {
		switch use.Name {
		case toolUpdatePlan:
			r.st.plan = parsePlan(use.Input)
			r.svc.track(r.st)
			r.emit(models.AgentEvent{Kind: models.AgentEventKindPlan, Plan: nonNilPlan(r.st.plan)})
			results = append(results, anthropic.ToolResult(use.ID, prompt.AgentPlanUpdated, false))
		case toolAskUser:
			ask = parseQuestion(use)
		case toolBrowser:
			results = append(results, r.browse(use))
		case toolResearch:
			results = append(results, r.research(use))
		default:
			results = append(results, anthropic.ToolResult(use.ID, "There is no tool named "+use.Name+".", true))
		}
	}
	if ask == nil {
		r.st.appendUser(results...)
		r.save()
		return false
	}
	ask.Done = results
	r.st.question = ask
	return !r.answerPending()
}

func (r *runner) answerPending() bool {
	question := r.st.question
	r.setStatus(models.AgentStatusWaiting)
	r.emit(models.AgentEvent{Kind: models.AgentEventKindQuestion, Question: &models.AgentQuestion{Text: question.Text, Choices: question.Choices}})
	answer, ok := r.awaitAnswer()
	if !ok {
		r.stopped()
		return false
	}
	r.st.question = nil
	r.st.appendUser(append(question.Done, anthropic.ToolResult(question.ToolUseID, answer, false))...)
	r.setStatus(models.AgentStatusRunning)
	return true
}

func (r *runner) awaitAnswer() (string, bool) {
	r.waiting.Store(true)
	defer r.waiting.Store(false)
	began := time.Now()
	defer func() { r.waited += time.Since(began) }()
	timer := time.NewTimer(r.svc.answerWait)
	defer timer.Stop()
	select {
	case answer := <-r.answers:
		return answer, true
	case <-timer.C:
		return prompt.AgentNoAnswer, true
	case <-r.ctx.Done():
		return "", false
	}
}

func (r *runner) takeNotes() bool {
	took := false
	for {
		select {
		case note := <-r.notes:
			r.st.appendUser(anthropic.Text(prompt.AgentSteerNote(note)))
			took = true
		default:
			return took
		}
	}
}

func (r *runner) active() time.Duration {
	return time.Since(r.started) - r.waited
}

func (r *runner) overLimit() string {
	switch {
	case r.st.steps >= r.profile().maxSteps:
		return "It ran out of steps before finishing."
	case r.active() >= r.profile().wall:
		return "It ran out of time before finishing."
	}
	return ""
}

func (r *runner) nudge() {
	stepsUsed := float64(r.st.steps) >= wrapUpShare*float64(r.profile().maxSteps)
	timeUsed := r.active().Seconds() >= wrapUpShare*r.profile().wall.Seconds()
	r.nudgeOnce(prompt.AgentWrapUpSteps, stepsUsed)
	r.nudgeOnce(prompt.AgentWrapUpTime, timeUsed)
}

func (r *runner) nudgeOnce(note string, due bool) {
	if due && !r.nudgedFor[note] {
		r.nudgedFor[note] = true
		r.st.appendUser(anthropic.Text(note))
	}
}

func (r *runner) finishUnlessSteered(text string) bool {
	if r.takeNotes() {
		return false
	}
	report, images := r.report(text)
	if r.takeNotes() {
		return false
	}
	r.finish(report, images)
	return true
}

func (r *runner) report(text string) (string, []models.AgentImage) {
	if r.st.short {
		return shortReport(text), nil
	}
	return text, r.svc.pictures(r.ctx, text)
}

func (r *runner) finish(text string, images []models.AgentImage) {
	r.st.result = text
	r.st.question = nil
	r.emit(models.AgentEvent{Kind: models.AgentEventKindAnswer, Text: text, Images: images})
	r.setStatus(models.AgentStatusDone)
}

func (r *runner) fail(reason string) {
	r.st.failure = reason
	r.emit(models.AgentEvent{Kind: models.AgentEventKindError, Text: reason})
	r.setStatus(models.AgentStatusFailed)
}

func (r *runner) stopped() {
	if !r.byUser.Load() {
		r.save()
		return
	}
	r.st.question = nil
	r.setStatus(models.AgentStatusCancelled)
}

func (r *runner) setStatus(status models.AgentStatus) {
	r.st.status = status
	r.save()
	r.svc.track(r.st)
	r.reportFinished()
	r.emit(models.AgentEvent{Kind: models.AgentEventKindStatus, Status: status})
}

func (r *runner) emit(event models.AgentEvent) {
	r.svc.hub.emit(r.ctx, r.st.id, event)
}

func (r *runner) save() {
	if err := r.st.save(r.ctx, r.svc.queries); err != nil && !errors.Is(err, context.Canceled) {
		global.Logger.Warn("agent job not saved", "job", r.st.id, "error", err)
	}
}

func (r *runner) profile() profile {
	return r.svc.profileFor(r.st.depth)
}
