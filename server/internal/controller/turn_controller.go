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
	"server-bui/internal/service/job"
	"server-bui/internal/service/stt"
	"server-bui/internal/service/tts"
	"server-bui/pkg/apperr"
	"server-bui/pkg/jsonutil"
	"server-bui/pkg/response"
	"server-bui/pkg/utils"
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
	Type        string                      `json:"type"`
	Target      string                      `json:"target"`
	Value       string                      `json:"value"`
	Query       string                      `json:"query"`
	Text        string                      `json:"text"`
	Goal        string                      `json:"goal"`
	Synonyms    []string                    `json:"synonyms"`
	Values      map[string]string           `json:"values"`
	FinalAction string                      `json:"finalAction"`
	Mode        string                      `json:"mode"`
	Plan        []string                    `json:"plan"`
	Task        string                      `json:"task"`
	Blocks      []models.UIBlockInstruction `json:"blocks"`
	Summary     string                      `json:"summary"`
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
		global.Logger.Info("stt streamed by the client", "elapsedMs", time.Since(start).Milliseconds(), "finalTextAfterStopMs", req.clientSttMs, "transcript", transcript)
		tc.emit(c, "transcript.final", models.TranscriptEvent{Text: transcript})
	} else {
		var err error
		transcript, _, err = tc.sttService.Transcribe(ctx, req.sttProvider, req.audio, req.audioContentType)
		if err != nil {
			emitError(c, "stt", err)
			return
		}
		global.Logger.Info("stt done", "elapsedMs", time.Since(start).Milliseconds(), "audioBytes", len(req.audio), "transcript", transcript)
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

	activity, journeyShrunk := prompt.FitSpokenActivity(req.activity, global.Config.Turn.JourneyBudgetChars)
	composedMessage, contextPrefixLen := prompt.ComposeActionPrompt(transcript, req.browserCtx, req.historySummary, req.recentTurns, req.lastInteraction, req.plan, req.gestureCandidates, activity, req.pendingReply, pendingJob, agentsBusy)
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
			"url", req.browserCtx.URL,
			"title", req.browserCtx.Title,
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
					global.Logger.Warn("model's blocks array failed to parse, dropping", "error", err.Error(), "rawPreview", utils.Truncate(string(raw), 500))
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
			tc.speakSentence(c, ctx, req.ttsProvider, sentenceIndex, sentence, start)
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
			tc.emit(c, "action", models.ActionEvent{Type: early.Type, Text: early.Text, Goal: early.Goal})

		case blocks := <-blocksCh:
			blocksLiveHandled = true
			blocksExpected = len(blocks)
			blocksEmittedCount, pendingReveals = tc.emitBlocks(c, blocks)

		case ack := <-ackCh:
			if sentenceIndex == 0 && ack.text != "" && !earlyActionEmitted {
				ackSpoken = true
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
			if sentenceIndex == 0 && !earlyActionEmitted {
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
		e := emitError(c, "llm", completionErr)
		if e.Reason == apperr.ReasonCancelled {
			return
		}
		if !realSentenceSpoken {
			tc.speakSentence(c, ctx, req.ttsProvider, sentenceIndex, failureLine(e, modelFailureLine), start)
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
		global.Logger.Warn("model returned malformed JSON after the annotate hand-off, ignoring", "elapsedMs", time.Since(start).Milliseconds(), "contentPreview", utils.Truncate(content, 500))
		tc.emit(c, "done", models.DoneEvent{TotalSentences: sentenceIndex, PendingJob: pendingJobStatus})
		return
	}
	if parseFailed {
		global.Logger.Warn("model returned malformed JSON", "elapsedMs", time.Since(start).Milliseconds(), "contentPreview", utils.Truncate(content, 500))
		emitError(c, "llm", errors.New("model returned malformed JSON"))
		if !realSentenceSpoken {
			tc.speakSentence(c, ctx, req.ttsProvider, sentenceIndex, modelFailureLine, start)
			sentenceIndex++
		}
		tc.emit(c, "done", models.DoneEvent{TotalSentences: sentenceIndex, PendingJob: pendingJobStatus})
		return
	}

	if problems := validateTurnCompletion(parsed, firstTopLevelKey(content)); len(problems) > 0 {
		global.Logger.Warn("turn response failed validation", "promptVersion", prompt.TurnActionPromptVersion, "type", parsed.Type, "problems", strings.Join(problems, "; "), "contentPreview", utils.Truncate(content, 300))
	}

	if parsed.Type == "background_task" {
		tc.handleBackgroundTask(c, ctx, req, authedUser.ID, parsed, sentenceIndex, start, pendingJobStatus)
		return
	}

	if parsed.Type != "" && parsed.Type != "reply" {
		if realSentenceSpoken && parsed.Type == "annotate" {
			global.Logger.Warn("annotate turn spoke its own text; the type key probably came after text", "sentencesSpoken", sentenceIndex)
		}
		global.Logger.Info("turn done (action)", "elapsedMs", time.Since(start).Milliseconds(), "type", parsed.Type, "goal", parsed.Goal, "finalAction", parsed.FinalAction, "mode", parsed.Mode, "values", len(parsed.Values), "ackSpoken", ackSpoken, "turnSentencesDropped", droppedSentences)
		if earlyActionEmitted && parsed.Type == "annotate" {
			tc.emit(c, "done", models.DoneEvent{TotalSentences: sentenceIndex, Summary: parsed.Summary, PendingJob: pendingJobStatus})
			return
		}
		tc.emit(c, "action", models.ActionEvent{
			Type:        parsed.Type,
			Target:      parsed.Target,
			Value:       parsed.Value,
			Query:       parsed.Query,
			Text:        parsed.Text,
			Goal:        parsed.Goal,
			Synonyms:    parsed.Synonyms,
			Values:      parsed.Values,
			FinalAction: parsed.FinalAction,
			Mode:        parsed.Mode,
			Plan:        parsed.Plan,
		})
		tc.emit(c, "done", models.DoneEvent{TotalSentences: sentenceIndex, Summary: parsed.Summary, PendingJob: pendingJobStatus})
		return
	}

	if !realSentenceSpoken {
		text := parsed.Text
		if text == "" && parsed.Type == "" {
			text = content
		}
		if strings.TrimSpace(text) != "" {
			tc.speakSentence(c, ctx, req.ttsProvider, sentenceIndex, text, start)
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

func (tc *TurnController) speakSentence(c *gin.Context, ctx context.Context, ttsProvider string, index int, text string, turnStart time.Time) int64 {
	mime, b64, ttsMs, err := synthesizeAudio(ctx, tc.ttsService, ttsProvider, text)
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

func (tc *TurnController) speakAcknowledgment(c *gin.Context, ctx context.Context, ttsProvider string, text string, turnStart time.Time) int64 {
	mime, b64, ttsMs, err := synthesizeAudio(ctx, tc.ttsService, ttsProvider, text)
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
