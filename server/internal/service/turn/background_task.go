package turn

import (
	"errors"
	"math/rand"

	"server-bui/global"
	"server-bui/internal/models"
	"server-bui/internal/service/job"
	"server-bui/pkg/apperr"
)

var fillerLines = []string{
	"One sec, working on it.",
	"On it!",
	"Give me just a moment.",
	"Okay, let's see...",
	"Working on that now.",
}

func pickFiller() string {
	return fillerLines[rand.Intn(len(fillerLines))]
}

func backgroundTaskAssignedLine() string {
	lines := []string{
		"On it, I'll work on this in the background and let you know when it's ready.",
		"Got it, working on this in the background now, back in a bit with the result.",
		"Sure thing, I'll handle this in the background and follow up once it's done.",
	}
	return lines[rand.Intn(len(lines))]
}

const allAgentsBusyLine = "Ah, all my helpers are tied up right now, give it a minute and try again?"
const providerBusyLine = "Ah, I'm a little swamped right now, give me just a second and try again?"

const modelFailureLine = "Ugh, my brain just blanked on that one, mind asking again?"
const didNotCatchLine = "I didn't catch that. Try again?"
const jobSubmissionFailureLine = "Ah, I couldn't get that started, mind trying again in a bit?"

func failureLine(e *apperr.Error, fallback string) string {
	switch e.Reason {
	case apperr.ReasonBusy:
		return providerBusyLine
	case apperr.ReasonInternal, apperr.ReasonInvalidRequest:
		return fallback
	}
	return e.Message
}

func (r *run) backgroundTask(parsed turnCompletion) {
	if parsed.Task != string(models.TaskTypeDownloadMarkdown) {
		global.Logger.Warn("unsupported background task requested", "task", parsed.Task)
		r.out.Error(models.ErrorStageJob, errors.New("unsupported background task"))
		r.say(modelFailureLine)
		r.done(parsed.Summary)
		return
	}

	page := r.req.BrowserContext
	j, err := r.jobs.SubmitDownloadMarkdown(r.ctx, r.req.UserID, page.URL, page.Title, page.PrimaryContent, "")
	if errors.Is(err, job.ErrAllAgentsBusy) {
		global.Logger.Warn("model chose background_task while all agents busy", "elapsedMs", r.elapsedMs())
		r.say(allAgentsBusyLine)
		r.done(parsed.Summary)
		return
	}
	if err != nil {
		e := r.out.Error(models.ErrorStageJob, err)
		r.say(failureLine(e, jobSubmissionFailureLine))
		r.done("")
		return
	}

	r.say(backgroundTaskAssignedLine())
	global.Logger.Info("turn done (background_task)", "elapsedMs", r.elapsedMs(), "agentName", j.AgentName, "jobId", j.ID)
	r.out.Emit(models.TurnEventNameAction, models.ActionEvent{
		TurnAction: models.TurnAction{Type: models.TurnTypeBackgroundTask},
		AgentName:  models.AgentName(j.AgentName),
		JobID:      j.ID,
		TaskType:   models.TaskType(j.Type),
	})
	r.done(parsed.Summary)
}
