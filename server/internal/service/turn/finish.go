package turn

import (
	"errors"
	"strings"

	"server-bui/global"
	"server-bui/internal/models"
	"server-bui/internal/prompt"
	"server-bui/pkg/apperr"
	"server-bui/pkg/jsonutil"
)

type turnCompletion struct {
	models.TurnAction
	Task    string                      `json:"task"`
	Blocks  []models.UIBlockInstruction `json:"blocks"`
	Summary string                      `json:"summary"`
}

func (r *run) finish(transcript string, s *stream) {
	global.Logger.Info("llm completion finished",
		"elapsedMs", r.elapsedMs(),
		"contentBytes", len(s.content),
		"sentencesSpokenSoFar", r.spoken,
		"hasError", s.completionErr != nil,
	)
	if s.completionErr != nil {
		r.completionFailed(s)
		return
	}

	parsed, ok := r.parseCompletion(s)
	if !ok {
		return
	}
	if problems := validateTurnCompletion(parsed, firstTopLevelKey(s.content)); len(problems) > 0 {
		global.Logger.Warn("turn response failed validation", "promptVersion", prompt.TurnActionPromptVersion, "type", parsed.Type, "problems", strings.Join(problems, "; "), global.UserPreview("contentPreview", s.content, 300))
	}

	switch {
	case parsed.Type == models.TurnTypeBackgroundTask:
		r.backgroundTask(parsed)
	case parsed.Type != "" && parsed.Type != models.TurnTypeReply:
		r.handOff(parsed, s)
	default:
		r.reply(transcript, parsed, s)
	}
}

func (r *run) completionFailed(s *stream) {
	e := r.out.Error(models.ErrorStageLLM, s.completionErr)
	if e.Reason == apperr.ReasonCancelled {
		return
	}
	if !s.spokeRealSentence() {
		r.say(failureLine(e, modelFailureLine))
	}
	r.done("")
}

func (r *run) parseCompletion(s *stream) (turnCompletion, bool) {
	var parsed turnCompletion
	decodeErr := jsonutil.DecodeLenient(s.content, &parsed)
	if decodeErr == nil || errors.Is(decodeErr, jsonutil.ErrNoJSON) {
		return parsed, true
	}
	if s.earlyActionEmitted {
		global.Logger.Warn("model returned malformed JSON after the annotate hand-off, ignoring", "elapsedMs", r.elapsedMs(), global.UserPreview("contentPreview", s.content, 500))
		r.done("")
		return parsed, false
	}
	global.Logger.Warn("model returned malformed JSON", "elapsedMs", r.elapsedMs(), global.UserPreview("contentPreview", s.content, 500))
	r.out.Error(models.ErrorStageLLM, errors.New("model returned malformed JSON"))
	if !s.spokeRealSentence() {
		r.say(modelFailureLine)
	}
	r.done("")
	return parsed, false
}

func (r *run) handOff(parsed turnCompletion, s *stream) {
	if s.spokeRealSentence() && parsed.Type == models.TurnTypeAnnotate {
		global.Logger.Warn("annotate turn spoke its own text; the type key probably came after text", "sentencesSpoken", r.spoken)
	}
	global.Logger.Info("turn done (action)", "elapsedMs", r.elapsedMs(), "type", parsed.Type, global.UserText("goal", parsed.Goal), "finalAction", parsed.FinalAction, "mode", parsed.Mode, "values", len(parsed.Values), global.UserText("answerAfter", parsed.AnswerAfter), global.UserText("url", parsed.URL), "ackSpoken", s.ackSpoken, "turnSentencesDropped", s.droppedSentences)
	if !(s.earlyActionEmitted && parsed.Type == models.TurnTypeAnnotate) {
		r.out.Emit(models.TurnEventNameAction, models.ActionEvent{TurnAction: parsed.TurnAction})
	}
	r.done(parsed.Summary)
}

func (r *run) reply(transcript string, parsed turnCompletion, s *stream) {
	if !s.spokeRealSentence() {
		text := parsed.Text
		if text == "" && parsed.Type == "" {
			text = s.content
		}
		if strings.TrimSpace(text) != "" {
			r.say(text)
		}
	}

	if s.blocksLiveHandled {
		for _, p := range s.pendingReveals {
			if !p.revealed {
				r.out.Emit(models.TurnEventNameReveal, models.UIRevealEvent{ID: p.id})
			}
		}
	} else {
		s.blocksExpected = len(parsed.Blocks)
		var reveals []pendingBlockReveal
		s.blocksEmitted, reveals = r.emitBlocks(parsed.Blocks)
		for _, reveal := range reveals {
			r.out.Emit(models.TurnEventNameReveal, models.UIRevealEvent{ID: reveal.id})
		}
	}

	if s.blocksEmitted < s.blocksExpected {
		parsed.Summary = appendUIDropNotice(parsed.Summary)
	}
	if parsed.Type == "" && strings.TrimSpace(parsed.Summary) == "" {
		parsed.Summary = fallbackSummary(r.req.HistorySummary, transcript, s.content)
		global.Logger.Info("plain text reply, summary built on the server", "summaryRunes", len([]rune(parsed.Summary)))
	}

	global.Logger.Info("turn done", "elapsedMs", r.elapsedMs(), "totalSentences", r.spoken, "blocksExpected", s.blocksExpected, "blocksEmitted", s.blocksEmitted)
	r.done(parsed.Summary)
}
