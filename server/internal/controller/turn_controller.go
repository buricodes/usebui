package controller

import (
	"context"
	"encoding/json"
	"errors"
	"net/http"
	"regexp"
	"strings"
	"time"

	"github.com/gin-gonic/gin"

	"server-bui/global"
	"server-bui/internal/middlewares"
	"server-bui/internal/models"
	"server-bui/internal/prompt"
	"server-bui/internal/service/ai"
	"server-bui/internal/service/job"
	"server-bui/internal/service/stt"
	"server-bui/internal/service/tts"
	"server-bui/pkg/jsonutil"
	"server-bui/pkg/response"
)

type ackResult struct {
	text    string
	haikuMs int64
}

type TurnController struct {
	aiService  *ai.AIService
	ackService *ai.AcknowledgmentService
	ttsService *tts.TTSService
	sttService *stt.STTService
	jobService *job.JobService
}

func NewTurnController(aiService *ai.AIService, ackService *ai.AcknowledgmentService, ttsService *tts.TTSService, sttService *stt.STTService, jobService *job.JobService) *TurnController {
	return &TurnController{aiService: aiService, ackService: ackService, ttsService: ttsService, sttService: sttService, jobService: jobService}
}

type turnCompletion struct {
	Type     string                      `json:"type"`
	Target   string                      `json:"target"`
	Value    string                      `json:"value"`
	Query    string                      `json:"query"`
	Text     string                      `json:"text"`
	Goal     string                      `json:"goal"`
	Synonyms []string                    `json:"synonyms"`
	Plan     []string                    `json:"plan"`
	Steps    []models.TeachStep          `json:"steps"`
	Closing  string                      `json:"closing"`
	Task     string                      `json:"task"`
	Blocks   []models.UIBlockInstruction `json:"blocks"`
	Summary  string                      `json:"summary"`
}

func (tc *TurnController) Turn(c *gin.Context) {
	start := time.Now()

	req, ok := parseTurnRequest(c)
	if !ok {
		return
	}

	authedUser, ok := middlewares.UserFromContext(c)
	if !ok {
		global.Logger.Error("turn: no authenticated user in context despite ClerkAuth")
		response.Fail(c, http.StatusInternalServerError, "internal auth error")
		return
	}

	startSSE(c)

	ctx := c.Request.Context()

	var transcript string
	if req.proactive {
		global.Logger.Info("proactive turn, skipping STT", "elapsedMs", time.Since(start).Milliseconds())
	} else {
		var err error
		transcript, _, err = tc.sttService.Transcribe(ctx, req.sttProvider, req.audio, req.audioContentType)
		if err != nil {
			tc.emit(c, "error", models.ErrorEvent{Stage: "stt", Message: err.Error()})
			return
		}
		global.Logger.Info("stt done", "elapsedMs", time.Since(start).Milliseconds(), "audioBytes", len(req.audio))
		tc.emit(c, "transcript.final", models.TranscriptEvent{Text: transcript})
	}

	ackCh := make(chan ackResult, 1)
	if transcript != "" && tc.ackService != nil && tc.ackService.Available() {
		go func() {
			text, haikuMs, err := tc.ackService.Generate(ctx, transcript)
			if err != nil {
				global.Logger.Warn("dynamic acknowledgment failed", "error", err.Error())
				return
			}
			select {
			case ackCh <- ackResult{text: text, haikuMs: haikuMs}:
			default:
			}
		}()
	}

	var pendingJob *models.PendingJob
	var pendingJobStatus *models.PendingJobStatus
	if req.pendingJobID != 0 {
		j, err := tc.jobService.GetByID(ctx, req.pendingJobID)
		if err != nil {
			global.Logger.Warn("pendingJobId not found", "jobId", req.pendingJobID, "error", err.Error())
		} else if j.UserID != authedUser.ID {
			global.Logger.Warn("pendingJobId does not belong to authenticated user, ignoring", "jobId", req.pendingJobID)
		} else {
			pendingJob = &models.PendingJob{
				AgentName: j.AgentName,
				Status:    j.Status,
				Result:    job.ResultText(j),
				Error:     j.Error.String,
			}
			// A structured, conversation-independent signal so the caller
			// knows whether to keep resending this job id: the model may
			// not always mention a finished job in its spoken reply (e.g.
			// an unrelated message), but the caller still needs a reliable
			// way to know it's reached a terminal state and can stop.
			pendingJobStatus = &models.PendingJobStatus{JobID: j.ID, Status: j.Status}
		}
	}
	agentsBusy := !tc.jobService.AnyAgentFree()

	composedMessage, contextPrefixLen := prompt.ComposeActionPrompt(transcript, req.browserCtx, req.historySummary, req.recentTurns, req.teachContext, req.lastInteraction, req.plan, req.gestureCandidates, req.pendingReply, pendingJob, agentsBusy)
	contextBytes := len(req.contextRaw)
	global.Logger.Info("composed turn prompt",
		"elapsedMs", time.Since(start).Milliseconds(),
		"promptVersion", prompt.TurnActionPromptVersion,
		"aiProvider", req.aiProvider,
		"contextBytes", contextBytes,
		"promptBytes", len(composedMessage),
		"contextPrefixLen", contextPrefixLen,
		"gestureCandidateCount", len(req.gestureCandidates),
		"historySummaryBytes", len(req.historySummary),
		"recentTurnCount", len(req.recentTurns),
		"hasPendingReply", req.pendingReply != nil,
		"proactive", req.proactive,
	)
	if contextBytes > global.Config.Turn.LargeContextWarnBytes {
		global.Logger.Warn("context payload larger than expected",
			"contextBytes", contextBytes,
			"url", req.browserCtx.URL,
			"title", req.browserCtx.Title,
		)
	}

	sentenceCh := make(chan string, 4)
	blocksCh := make(chan []models.UIBlockInstruction, 1)
	earlyActionCh := make(chan turnCompletion, 1)
	earlyActionChecked := false
	earlyActionEmitted := false
	var content string
	var completionErr error

	tracker := newSentenceTracker(sentenceCh)
	firstTokenLogged := false
	firstTokenSignal := make(chan struct{})
	blocksSent := false
	onDelta := func(delta string) {
		if !firstTokenLogged {
			firstTokenLogged = true
			global.Logger.Info("first llm token", "elapsedMs", time.Since(start).Milliseconds())
			close(firstTokenSignal)
		}
		tracker.onDelta(delta)
		if !earlyActionChecked {
			if early, decided := detectEarlyAnnotate(tracker.Raw()); decided {
				earlyActionChecked = true
				if early.Type == "annotate" {
					earlyActionCh <- early
				}
			}
		}

		if !blocksSent {
			if raw, ok := tracker.Blocks(); ok {
				blocksSent = true
				var blocks []models.UIBlockInstruction
				if err := json.Unmarshal(raw, &blocks); err != nil {
					global.Logger.Warn("model's blocks array failed to parse, dropping", "error", err.Error(), "rawPreview", previewString(string(raw), 500))
				} else {
					blocksCh <- blocks
				}
			}
		}
	}

	go func() {
		defer close(sentenceCh)
		content, completionErr = tc.aiService.Complete(ctx, req.aiProvider, prompt.TurnActionSystemInstruction, composedMessage, contextPrefixLen, prompt.TurnActionResponseSchema, onDelta)
		tracker.flush()
	}()

	sentenceIndex := 0
	realSentenceCount := 0
	realSentenceSpoken := false
	blocksLiveHandled := false
	blocksEmittedCount := 0
	blocksExpected := 0
	var pendingReveals []pendingBlockReveal
	fillerDelay := time.Duration(global.Config.Turn.FillerDelaySeconds) * time.Second
	firstTokenWait := firstTokenSignal
	var fillerTimerC <-chan time.Time

collectingSentences:
	for {
		select {
		case sentence, ok := <-sentenceCh:
			if !ok {
				break collectingSentences
			}
			if sentenceIndex == 0 {
				global.Logger.Info("first sentence ready", "elapsedMs", time.Since(start).Milliseconds())
			}
			realSentenceSpoken = true
			tc.speakSentence(c, ctx, req.ttsProvider, sentenceIndex, sentence, start)
			sentenceIndex++
			realSentenceCount++

			for i := range pendingReveals {
				if !pendingReveals[i].revealed && realSentenceCount-1 == pendingReveals[i].afterSentence {
					tc.emit(c, "ui.reveal", models.UIRevealEvent{ID: pendingReveals[i].id})
					pendingReveals[i].revealed = true
				}
			}

		case early := <-earlyActionCh:
			earlyActionEmitted = true
			global.Logger.Info("annotate hand-off emitted early", "elapsedMs", time.Since(start).Milliseconds())
			tc.emit(c, "action", models.ActionEvent{Type: early.Type, Text: early.Text, Goal: early.Goal})

		case blocks := <-blocksCh:
			blocksLiveHandled = true
			blocksExpected = len(blocks)
			blocksEmittedCount, pendingReveals = tc.emitBlocks(c, blocks)

		case ack := <-ackCh:
			if sentenceIndex == 0 && ack.text != "" {
				global.Logger.Info("speaking dynamic acknowledgment", "elapsedMs", time.Since(start).Milliseconds())
				ttsMs := tc.speakAcknowledgment(c, ctx, req.ttsProvider, ack.text, start)
				global.Logger.Info("dynamic acknowledgment timing", "haikuMs", ack.haikuMs, "ttsMs", ttsMs, "totalMs", ack.haikuMs+ttsMs)
				sentenceIndex++
			}

		case <-firstTokenWait:
			firstTokenWait = nil
			fillerTimerC = time.After(fillerDelay)

		case <-fillerTimerC:
			fillerTimerC = nil
			if sentenceIndex == 0 {
				global.Logger.Info("speaking filler", "elapsedMs", time.Since(start).Milliseconds())
				tc.speakSentence(c, ctx, req.ttsProvider, sentenceIndex, pickFiller(), start)
				sentenceIndex++
			}
		}
	}

	global.Logger.Info("llm completion finished",
		"elapsedMs", time.Since(start).Milliseconds(),
		"contentBytes", len(content),
		"sentencesSpokenSoFar", sentenceIndex,
		"hasError", completionErr != nil,
	)

	if completionErr != nil {
		busy := errors.Is(completionErr, ai.ErrProviderBusy)
		if busy {
			global.Logger.Warn("provider at capacity", "elapsedMs", time.Since(start).Milliseconds(), "aiProvider", req.aiProvider)
		} else {
			global.Logger.Error("turn failed at llm stage", "elapsedMs", time.Since(start).Milliseconds(), "error", completionErr.Error())
		}
		tc.emit(c, "error", models.ErrorEvent{Stage: "llm", Message: completionErr.Error()})
		if !realSentenceSpoken {
			line := modelFailureLine
			if busy {
				line = providerBusyLine
			}
			tc.speakSentence(c, ctx, req.ttsProvider, sentenceIndex, line, start)
			sentenceIndex++
		}
		tc.emit(c, "done", models.DoneEvent{TotalSentences: sentenceIndex, PendingJob: pendingJobStatus})
		return
	}

	var parsed turnCompletion
	var parseFailed bool
	if extracted := jsonutil.ExtractJSON(content); extracted != nil {
		if err := json.Unmarshal(extracted, &parsed); err != nil {
			if err := json.Unmarshal(jsonutil.RepairUnescapedQuotes(extracted), &parsed); err != nil {
				if err := json.Unmarshal(jsonutil.RepairPrematureClose(jsonutil.RepairUnescapedQuotes(extracted)), &parsed); err != nil {
					if err := json.Unmarshal(jsonutil.ExtractFirstObject(content), &parsed); err != nil {
						parseFailed = true
					}
				}
			}
		}
	}

	if parseFailed && earlyActionEmitted {
		global.Logger.Warn("model returned malformed JSON after the annotate hand-off, ignoring", "elapsedMs", time.Since(start).Milliseconds(), "contentPreview", previewString(content, 500))
		tc.emit(c, "done", models.DoneEvent{TotalSentences: sentenceIndex, PendingJob: pendingJobStatus})
		return
	}
	if parseFailed {
		global.Logger.Warn("model returned malformed JSON", "elapsedMs", time.Since(start).Milliseconds(), "contentPreview", previewString(content, 500))
		tc.emit(c, "error", models.ErrorEvent{Stage: "llm", Message: "model returned malformed JSON"})
		if !realSentenceSpoken {
			tc.speakSentence(c, ctx, req.ttsProvider, sentenceIndex, modelFailureLine, start)
			sentenceIndex++
		}
		tc.emit(c, "done", models.DoneEvent{TotalSentences: sentenceIndex, PendingJob: pendingJobStatus})
		return
	}

	if parsed.Type == "background_task" {
		tc.handleBackgroundTask(c, ctx, req, authedUser.ID, parsed, sentenceIndex, start, pendingJobStatus)
		return
	}

	if parsed.Type != "" && parsed.Type != "reply" {
		if realSentenceSpoken {
			global.Logger.Warn("action turn also produced spoken sentences before resolving — model likely included a stray \"text\" field alongside a non-reply type",
				"type", parsed.Type,
				"sentencesSpoken", sentenceIndex,
			)
		}
		global.Logger.Info("turn done (action)", "elapsedMs", time.Since(start).Milliseconds(), "type", parsed.Type, "stepCount", len(parsed.Steps))
		if earlyActionEmitted && parsed.Type == "annotate" {
			tc.emit(c, "done", models.DoneEvent{TotalSentences: sentenceIndex, Summary: parsed.Summary, PendingJob: pendingJobStatus})
			return
		}
		tc.emit(c, "action", models.ActionEvent{
			Type:     parsed.Type,
			Target:   parsed.Target,
			Value:    parsed.Value,
			Query:    parsed.Query,
			Text:     parsed.Text,
			Goal:     parsed.Goal,
			Synonyms: parsed.Synonyms,
			Plan:     parsed.Plan,
			Steps:    parsed.Steps,
			Closing:  parsed.Closing,
		})
		tc.emit(c, "done", models.DoneEvent{TotalSentences: sentenceIndex, Summary: parsed.Summary, PendingJob: pendingJobStatus})
		return
	}

	if sentenceIndex == 0 {
		text := parsed.Text
		if text == "" {
			text = content
		}
		tc.speakSentence(c, ctx, req.ttsProvider, 0, text, start)
		sentenceIndex = 1
	}

	if !blocksLiveHandled {
		blocksExpected = len(parsed.Blocks)
		var reveals []pendingBlockReveal
		blocksEmittedCount, reveals = tc.emitBlocks(c, parsed.Blocks)
		for _, r := range reveals {
			tc.emit(c, "ui.reveal", models.UIRevealEvent{ID: r.id})
		}
	} else {
		for _, p := range pendingReveals {
			if !p.revealed {
				tc.emit(c, "ui.reveal", models.UIRevealEvent{ID: p.id})
			}
		}
	}
	if blocksEmittedCount < blocksExpected {
		parsed.Summary = appendUIDropNotice(parsed.Summary)
	}

	global.Logger.Info("turn done", "elapsedMs", time.Since(start).Milliseconds(), "totalSentences", sentenceIndex, "blocksExpected", blocksExpected, "blocksEmitted", blocksEmittedCount)
	tc.emit(c, "done", models.DoneEvent{TotalSentences: sentenceIndex, Summary: parsed.Summary, PendingJob: pendingJobStatus})
}

func (tc *TurnController) speakSentence(c *gin.Context, ctx context.Context, ttsProvider string, index int, text string, turnStart time.Time) int64 {
	mime, b64, ttsMs, err := synthesizeAudio(ctx, tc.ttsService, ttsProvider, text)
	if index == 0 {
		global.Logger.Info("first tts done",
			"ttsMs", ttsMs,
			"elapsedMs", time.Since(turnStart).Milliseconds(),
		)
	}
	if err != nil {
		tc.emit(c, "error", models.ErrorEvent{Stage: "tts", Message: err.Error()})
		return ttsMs
	}

	tc.emit(c, "reply.sentence", models.ReplySentenceEvent{Index: index, Text: text})
	tc.emit(c, "audio.chunk", models.AudioChunkEvent{
		SentenceIndex: index,
		Seq:           0,
		Mime:          mime,
		B64:           b64,
	})
	return ttsMs
}

func (tc *TurnController) speakAcknowledgment(c *gin.Context, ctx context.Context, ttsProvider string, text string, turnStart time.Time) int64 {
	mime, b64, ttsMs, err := synthesizeAudio(ctx, tc.ttsService, ttsProvider, text)
	global.Logger.Info("first tts done",
		"ttsMs", ttsMs,
		"elapsedMs", time.Since(turnStart).Milliseconds(),
	)
	if err != nil {
		tc.emit(c, "error", models.ErrorEvent{Stage: "tts", Message: err.Error()})
		return ttsMs
	}

	tc.emit(c, "acknowledgment", models.AcknowledgmentEvent{Text: text, Mime: mime, B64: b64})
	return ttsMs
}

func (tc *TurnController) emit(c *gin.Context, event string, payload any) {
	emitSSE(c, event, payload)
}

func previewString(s string, n int) string {
	if len(s) <= n {
		return s
	}
	return s[:n] + "…"
}

var (
	earlyTypeRe         = regexp.MustCompile(`"type"\s*:\s*"([a-z_]+)"`)
	earlyAnnotateGoalRe = regexp.MustCompile(`"goal"\s*:\s*("(?:[^"\\]|\\.)*")`)
	earlyAnnotateTextRe = regexp.MustCompile(`"text"\s*:\s*("(?:[^"\\]|\\.)*")`)
)

func detectEarlyAnnotate(raw string) (early turnCompletion, decided bool) {
	typeMatch := earlyTypeRe.FindStringSubmatch(raw)
	if typeMatch == nil {
		return turnCompletion{}, false
	}
	if typeMatch[1] != "annotate" {
		return turnCompletion{Type: typeMatch[1]}, true
	}
	goalMatch := earlyAnnotateGoalRe.FindStringSubmatch(raw)
	if goalMatch == nil {
		return turnCompletion{}, false
	}
	var goal, text string
	if err := json.Unmarshal([]byte(goalMatch[1]), &goal); err != nil || strings.TrimSpace(goal) == "" {
		return turnCompletion{}, false
	}
	if textMatch := earlyAnnotateTextRe.FindStringSubmatch(raw); textMatch != nil {
		_ = json.Unmarshal([]byte(textMatch[1]), &text)
	}
	return turnCompletion{Type: "annotate", Text: text, Goal: goal}, true
}
