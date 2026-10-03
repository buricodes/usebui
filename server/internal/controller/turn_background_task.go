package controller

import (
	"context"
	"errors"
	"math/rand"
	"time"

	"github.com/gin-gonic/gin"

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

func (tc *TurnController) handleBackgroundTask(c *gin.Context, ctx context.Context, req turnRequest, userID int64, parsed turnCompletion, sentenceIndex int, start time.Time, pendingJobStatus *models.PendingJobStatus) {
	if parsed.Task != "download_markdown" {
		global.Logger.Warn("unsupported background task requested", "task", parsed.Task)
		emitError(c, "job", errors.New("unsupported background task"))
		tc.speakSentence(c, ctx, sentenceIndex, modelFailureLine, start)
		sentenceIndex++
		tc.emit(c, "done", models.DoneEvent{TotalSentences: sentenceIndex, Summary: parsed.Summary, PendingJob: pendingJobStatus})
		return
	}

	j, err := tc.jobService.SubmitDownloadMarkdown(ctx, userID, req.browserCtx.URL, req.browserCtx.Title, req.browserCtx.PrimaryContent, "")
	if errors.Is(err, job.ErrAllAgentsBusy) {
		global.Logger.Warn("model chose background_task while all agents busy", "elapsedMs", time.Since(start).Milliseconds())
		tc.speakSentence(c, ctx, sentenceIndex, allAgentsBusyLine, start)
		sentenceIndex++
		tc.emit(c, "done", models.DoneEvent{TotalSentences: sentenceIndex, Summary: parsed.Summary, PendingJob: pendingJobStatus})
		return
	}
	if err != nil {
		e := emitError(c, "job", err)
		tc.speakSentence(c, ctx, sentenceIndex, failureLine(e, jobSubmissionFailureLine), start)
		sentenceIndex++
		tc.emit(c, "done", models.DoneEvent{TotalSentences: sentenceIndex, PendingJob: pendingJobStatus})
		return
	}

	tc.speakSentence(c, ctx, sentenceIndex, backgroundTaskAssignedLine(), start)
	sentenceIndex++

	global.Logger.Info("turn done (background_task)", "elapsedMs", time.Since(start).Milliseconds(), "agentName", j.AgentName, "jobId", j.ID)
	tc.emit(c, "action", models.ActionEvent{
		TurnAction: models.TurnAction{Type: "background_task"},
		AgentName:  j.AgentName,
		JobID:      j.ID,
		TaskType:   j.Type,
	})
	tc.emit(c, "done", models.DoneEvent{TotalSentences: sentenceIndex, Summary: parsed.Summary, PendingJob: pendingJobStatus})
}
