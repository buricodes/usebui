package controller

import (
	"context"
	"encoding/json"
	"errors"
	"net/http"
	"strings"
	"time"

	"github.com/gin-gonic/gin"

	"server-bui/global"
	"server-bui/internal/middlewares"
	"server-bui/internal/models"
	"server-bui/internal/prompt"
	"server-bui/internal/service/ai"
	"server-bui/internal/service/elevenlabs"
	"server-bui/internal/service/job"
	"server-bui/pkg/apperr"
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
	elevenLabs *elevenlabs.Client
	jobService *job.JobService
}

func NewTurnController(aiService *ai.AIService, ackService *ai.AcknowledgmentService, elevenLabs *elevenlabs.Client, jobService *job.JobService) *TurnController {
	return &TurnController{aiService: aiService, ackService: ackService, elevenLabs: elevenLabs, jobService: jobService}
}

type turnCompletion struct {
	models.TurnAction
	Task    string                      `json:"task"`
	Blocks  []models.UIBlockInstruction `json:"blocks"`
	Summary string                      `json:"summary"`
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
	} else if req.transcript != "" {
		transcript = req.transcript
		global.Logger.Info("stt streamed by the client", "elapsedMs", time.Since(start).Milliseconds(), "finalTextAfterStopMs", req.clientSttMs, global.UserText("transcript", transcript))
		tc.emit(c, "transcript.final", models.TranscriptEvent{Text: transcript})
	} else {
		var err error
		transcript, _, err = tc.elevenLabs.Transcribe(ctx, req.audio, req.audioContentType)
		if err != nil {
			emitError(c, "stt", err)
			return
		}
		global.Logger.Info("stt done", "elapsedMs", time.Since(start).Milliseconds(), "audioBytes", len(req.audio), global.UserText("transcript", transcript))
		tc.emit(c, "transcript.final", models.TranscriptEvent{Text: transcript})
	}

	if !req.proactive && strings.TrimSpace(transcript) == "" {
		global.Logger.Info("empty transcript, not calling the model", "elapsedMs", time.Since(start).Milliseconds(), "audioBytes", len(req.audio))
		tc.speakSentence(c, ctx, 0, didNotCatchLine, start)
		tc.emit(c, "done", models.DoneEvent{TotalSentences: 1})
		return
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
		j, err := tc.jobService.GetForUser(ctx, authedUser.ID, req.pendingJobID)
		if err != nil {
			global.Logger.Warn("pendingJobId not found for this user", "jobId", req.pendingJobID, "error", err.Error())
		} else {
			pendingJob = &models.PendingJob{
				AgentName: j.AgentName,
				Status:    j.Status,
				Result:    job.ResultText(j),
				Error:     j.Error.String,
			}
			pendingJobStatus = &models.PendingJobStatus{JobID: j.ID, Status: j.Status}
		}
	}
	agentsBusy := !tc.jobService.AgentLikelyFree()

	activity, journeyShrunk := prompt.FitSpokenActivity(req.activity, global.Config.Turn.JourneyBudgetChars)
	composedMessage, contextPrefixLen := prompt.ComposeActionPrompt(transcript, req.browserCtx, req.historySummary, req.recentTurns, req.lastInteraction, req.gestureCandidates, activity, req.pendingReply, pendingJob, agentsBusy)
	contextBytes := len(req.contextRaw)
	global.Logger.Info("composed turn prompt",
		"elapsedMs", time.Since(start).Milliseconds(),
		"promptVersion", prompt.TurnActionPromptVersion,
		"contextBytes", contextBytes,
		"promptBytes", len(composedMessage),
		"contextPrefixLen", contextPrefixLen,
		"gestureCandidateCount", len(req.gestureCandidates),
		"historySummaryBytes", len(req.historySummary),
		"recentTurnCount", len(req.recentTurns),
		"hasPendingReply", req.pendingReply != nil,
		"pageChanges", len(req.activity.PageChanges),
		"journeyPages", len(req.activity.Journey),
		"journeyPassedThrough", req.activity.PassedThrough(),
		"journeyShrunk", journeyShrunk,
		"activityBytes", len(prompt.FormatSpokenActivity(activity)),
		"proactive", req.proactive,
	)
	if contextBytes > global.Config.Turn.LargeContextWarnBytes {
		global.Logger.Warn("context payload larger than expected",
			"contextBytes", contextBytes,
			global.UserText("url", req.browserCtx.URL),
			global.UserText("title", req.browserCtx.Title),
		)
	}

	sentenceCh := make(chan string, 4)
	blocksCh := make(chan []models.UIBlockInstruction, 1)
	earlyActionCh := make(chan turnCompletion, 1)
	typeCh := make(chan string, 1)
	streamType := ""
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
		if streamType == "" {
			if t, ok := topLevelString(tracker.Raw()+delta, topLevelTypeRe); ok {
				streamType = t
				typeCh <- t
			}
		}
		tracker.onDelta(delta)
		if streamType == "annotate" && !earlyActionChecked {
			if early, ok := detectEarlyAnnotate(tracker.Raw()); ok {
				earlyActionChecked = true
				earlyActionCh <- early
			}
		}

		if !blocksSent {
			if raw, ok := tracker.Blocks(); ok {
				blocksSent = true
				var blocks []models.UIBlockInstruction
				if err := json.Unmarshal(raw, &blocks); err != nil {
					global.Logger.Warn("model's blocks array failed to parse, dropping", "error", err.Error(), global.UserPreview("rawPreview", string(raw), 500))
				} else {
					blocksCh <- blocks
				}
			}
		}
	}

	go func() {
		defer close(sentenceCh)
		content, completionErr = tc.aiService.Turn.Complete(ctx, prompt.TurnActionSystemInstruction, composedMessage, contextPrefixLen, prompt.TurnActionResponseSchema, onDelta)
		tracker.flush()
	}()

	sentenceIndex := 0
	turnType := ""
	ackSpoken := false
	droppedSentences := 0
	readType := func() {
		select {
		case t := <-typeCh:
			turnType = t
		default:
		}
	}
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
			if turnType == "" {
				readType()
			}
			if !shouldSpeakTurnText(turnType, ackSpoken) {
				droppedSentences++
				continue
			}
			if realSentenceCount == 0 {
				global.Logger.Info("first sentence ready", "elapsedMs", time.Since(start).Milliseconds(), "afterAck", ackSpoken)
			}
			realSentenceSpoken = true
			tc.speakSentence(c, ctx, sentenceIndex, sentence, start)
			sentenceIndex++
			realSentenceCount++

			for i := range pendingReveals {
				if !pendingReveals[i].revealed && realSentenceCount-1 == pendingReveals[i].afterSentence {
					tc.emit(c, "ui.reveal", models.UIRevealEvent{ID: pendingReveals[i].id})
					pendingReveals[i].revealed = true
				}
			}

		case t := <-typeCh:
			turnType = t

		case early := <-earlyActionCh:
			earlyActionEmitted = true
			global.Logger.Info("annotate hand-off emitted early", "elapsedMs", time.Since(start).Milliseconds())
			tc.emit(c, "action", models.ActionEvent{TurnAction: models.TurnAction{Type: early.Type, Text: early.Text, Goal: early.Goal}})

		case blocks := <-blocksCh:
			blocksLiveHandled = true
			blocksExpected = len(blocks)
			blocksEmittedCount, pendingReveals = tc.emitBlocks(c, blocks)

		case ack := <-ackCh:
			if sentenceIndex == 0 && ack.text != "" && !earlyActionEmitted {
				ackSpoken = true
				global.Logger.Info("speaking dynamic acknowledgment", "elapsedMs", time.Since(start).Milliseconds())
				ttsMs := tc.speakAcknowledgment(c, ctx, ack.text, start)
				global.Logger.Info("dynamic acknowledgment timing", "haikuMs", ack.haikuMs, "ttsMs", ttsMs, "totalMs", ack.haikuMs+ttsMs)
				sentenceIndex++
			}

		case <-firstTokenWait:
			firstTokenWait = nil
			fillerTimerC = time.After(fillerDelay)

		case <-fillerTimerC:
			fillerTimerC = nil
			if sentenceIndex == 0 && !earlyActionEmitted {
				global.Logger.Info("speaking filler", "elapsedMs", time.Since(start).Milliseconds())
				tc.speakSentence(c, ctx, sentenceIndex, pickFiller(), start)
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
		e := emitError(c, "llm", completionErr)
		if e.Reason == apperr.ReasonCancelled {
			return
		}
		if !realSentenceSpoken {
			tc.speakSentence(c, ctx, sentenceIndex, failureLine(e, modelFailureLine), start)
			sentenceIndex++
		}
		tc.emit(c, "done", models.DoneEvent{TotalSentences: sentenceIndex, PendingJob: pendingJobStatus})
		return
	}

	var parsed turnCompletion
	decodeErr := jsonutil.DecodeLenient(content, &parsed)
	parseFailed := decodeErr != nil && !errors.Is(decodeErr, jsonutil.ErrNoJSON)

	if parseFailed && earlyActionEmitted {
		global.Logger.Warn("model returned malformed JSON after the annotate hand-off, ignoring", "elapsedMs", time.Since(start).Milliseconds(), global.UserPreview("contentPreview", content, 500))
		tc.emit(c, "done", models.DoneEvent{TotalSentences: sentenceIndex, PendingJob: pendingJobStatus})
		return
	}
	if parseFailed {
		global.Logger.Warn("model returned malformed JSON", "elapsedMs", time.Since(start).Milliseconds(), global.UserPreview("contentPreview", content, 500))
		emitError(c, "llm", errors.New("model returned malformed JSON"))
		if !realSentenceSpoken {
			tc.speakSentence(c, ctx, sentenceIndex, modelFailureLine, start)
			sentenceIndex++
		}
		tc.emit(c, "done", models.DoneEvent{TotalSentences: sentenceIndex, PendingJob: pendingJobStatus})
		return
	}

	if problems := validateTurnCompletion(parsed, firstTopLevelKey(content)); len(problems) > 0 {
		global.Logger.Warn("turn response failed validation", "promptVersion", prompt.TurnActionPromptVersion, "type", parsed.Type, "problems", strings.Join(problems, "; "), global.UserPreview("contentPreview", content, 300))
	}

	if parsed.Type == "background_task" {
		tc.handleBackgroundTask(c, ctx, req, authedUser.ID, parsed, sentenceIndex, start, pendingJobStatus)
		return
	}

	if parsed.Type != "" && parsed.Type != "reply" {
		if realSentenceSpoken && parsed.Type == "annotate" {
			global.Logger.Warn("annotate turn spoke its own text; the type key probably came after text", "sentencesSpoken", sentenceIndex)
		}
		global.Logger.Info("turn done (action)", "elapsedMs", time.Since(start).Milliseconds(), "type", parsed.Type, global.UserText("goal", parsed.Goal), "finalAction", parsed.FinalAction, "mode", parsed.Mode, "values", len(parsed.Values), "ackSpoken", ackSpoken, "turnSentencesDropped", droppedSentences)
		if earlyActionEmitted && parsed.Type == "annotate" {
			tc.emit(c, "done", models.DoneEvent{TotalSentences: sentenceIndex, Summary: parsed.Summary, PendingJob: pendingJobStatus})
			return
		}
		tc.emit(c, "action", models.ActionEvent{TurnAction: parsed.TurnAction})
		tc.emit(c, "done", models.DoneEvent{TotalSentences: sentenceIndex, Summary: parsed.Summary, PendingJob: pendingJobStatus})
		return
	}

	if !realSentenceSpoken {
		text := parsed.Text
		if text == "" && parsed.Type == "" {
			text = content
		}
		if strings.TrimSpace(text) != "" {
			tc.speakSentence(c, ctx, sentenceIndex, text, start)
			sentenceIndex++
		}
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
	if parsed.Type == "" && strings.TrimSpace(parsed.Summary) == "" {
		parsed.Summary = fallbackSummary(req.historySummary, transcript, content)
		global.Logger.Info("plain text reply, summary built on the server", "summaryRunes", len([]rune(parsed.Summary)))
	}

	global.Logger.Info("turn done", "elapsedMs", time.Since(start).Milliseconds(), "totalSentences", sentenceIndex, "blocksExpected", blocksExpected, "blocksEmitted", blocksEmittedCount)
	tc.emit(c, "done", models.DoneEvent{TotalSentences: sentenceIndex, Summary: parsed.Summary, PendingJob: pendingJobStatus})
}

func (tc *TurnController) speakSentence(c *gin.Context, ctx context.Context, index int, text string, turnStart time.Time) int64 {
	mime, b64, ttsMs, err := synthesizeAudio(ctx, tc.elevenLabs, text)
	if index == 0 {
		global.Logger.Info("first tts done",
			"ttsMs", ttsMs,
			"elapsedMs", time.Since(turnStart).Milliseconds(),
		)
	}
	tc.emit(c, "reply.sentence", models.ReplySentenceEvent{Index: index, Text: text})
	if err != nil {
		emitError(c, "tts", err)
		return ttsMs
	}
	tc.emit(c, "audio.chunk", models.AudioChunkEvent{
		SentenceIndex: index,
		Seq:           0,
		Mime:          mime,
		B64:           b64,
	})
	return ttsMs
}

func (tc *TurnController) speakAcknowledgment(c *gin.Context, ctx context.Context, text string, turnStart time.Time) int64 {
	mime, b64, ttsMs, err := synthesizeAudio(ctx, tc.elevenLabs, text)
	global.Logger.Info("first tts done",
		"ttsMs", ttsMs,
		"elapsedMs", time.Since(turnStart).Milliseconds(),
	)
	if err != nil {
		emitError(c, "tts", err)
		return ttsMs
	}

	tc.emit(c, "acknowledgment", models.AcknowledgmentEvent{Text: text, Mime: mime, B64: b64})
	return ttsMs
}

func (tc *TurnController) emit(c *gin.Context, event string, payload any) {
	emitSSE(c, event, payload)
}
