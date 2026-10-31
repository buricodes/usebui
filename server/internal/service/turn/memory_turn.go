package turn

import (
	"errors"
	"strconv"
	"strings"

	"server-bui/global"
	"server-bui/internal/models"
	"server-bui/internal/prompt"
	"server-bui/internal/service/memory"
)

const (
	maxPointedShown      = 2
	memorySaveFailedLine = "I couldn't save that one. Try telling me again?"
	memorySecretLine     = "I don't keep passwords, card numbers or codes, so I left that out."
	memoryForgetMissLine = "I couldn't find that in what you've told me to remember."
	memoryForgottenLine  = "Done, I've forgotten that."
)

func (r *run) recallMemories(transcript string) []models.Memory {
	if r.memories == nil || r.req.UserID == 0 {
		return nil
	}
	found, err := r.memories.Recall(r.ctx, r.req.UserID, transcript+" "+r.req.BrowserContext.Title)
	if err != nil {
		global.Logger.Warn("memory recall failed", "error", err.Error())
	}
	r.recalled = found
	return found
}

func (r *run) pointedTexts() []string {
	var pointed []string
	for _, gesture := range r.req.Gestures {
		for _, text := range pointedTextsOf(gesture) {
			if len(pointed) == maxPointedShown {
				return pointed
			}
			pointed = append(pointed, "- "+text)
		}
	}
	return pointed
}

func (r *run) remember(transcript string, parsed turnCompletion) {
	page := r.req.BrowserContext
	saved, err := r.memories.Remember(r.ctx, r.req.UserID, prompt.MemoryWriterInput{
		Goal:      parsed.Goal,
		UserWords: transcript,
		Page:      models.MemorySource{URL: page.URL, Title: page.Title},
		Selection: page.Selection,
		Pointed:   r.pointedTexts(),
		Existing:  r.recalled,
	})
	if err != nil {
		global.Logger.Warn("memory save failed", "error", err.Error(), global.UserText("goal", parsed.Goal))
		r.say(memoryFailureLine(err))
		r.done(parsed.Summary)
		return
	}
	global.Logger.Info("turn done (remember)", "elapsedMs", r.elapsedMs(), "saved", len(saved), global.UserText("goal", parsed.Goal))
	r.out.Emit(models.TurnEventNameAction, models.ActionEvent{TurnAction: parsed.TurnAction})
	r.done(parsed.Summary)
}

func memoryFailureLine(err error) string {
	if errors.Is(err, memory.ErrOnlySecrets) {
		return memorySecretLine
	}
	return memorySaveFailedLine
}

func (r *run) memoryIDFor(ref string) (int64, bool) {
	index, err := strconv.Atoi(strings.TrimPrefix(strings.TrimSpace(ref), "M"))
	if err != nil || index < 1 || index > len(r.recalled) {
		return 0, false
	}
	return r.recalled[index-1].ID, true
}

func (r *run) forget(parsed turnCompletion) {
	forgotten := 0
	for _, ref := range parsed.Refs {
		id, ok := r.memoryIDFor(ref)
		if !ok {
			continue
		}
		if removed, err := r.memories.Delete(r.ctx, r.req.UserID, id); err == nil && removed {
			forgotten++
		}
	}
	global.Logger.Info("turn done (forget)", "elapsedMs", r.elapsedMs(), "forgotten", forgotten)
	if parsed.Text == "" {
		r.say(map[bool]string{true: memoryForgottenLine, false: memoryForgetMissLine}[forgotten > 0])
	}
	r.out.Emit(models.TurnEventNameAction, models.ActionEvent{TurnAction: parsed.TurnAction})
	r.done(parsed.Summary)
}

func pointedTextsOf(gesture models.Gesture) []string {
	if gesture.CircledText != "" {
		return []string{gesture.CircledText}
	}
	var texts []string
	for _, candidate := range gesture.Candidates {
		text := strings.TrimSpace(strings.Join([]string{candidate.Text, candidate.Value, candidate.URL}, " "))
		if text != "" {
			texts = append(texts, text)
		}
	}
	return texts
}
