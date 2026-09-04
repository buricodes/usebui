package controller

import (
	"context"
	"crypto/rand"
	"encoding/base64"
	"encoding/hex"
	"encoding/json"
	"errors"
	"io"
	mathrand "math/rand"
	"net/http"
	"strconv"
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
	"server-bui/internal/uicomponent"
	"server-bui/pkg/jsonutil"
	"server-bui/pkg/response"
)

type TurnController struct {
	aiService  *ai.AIService
	ttsService *tts.TTSService
	sttService *stt.STTService
	jobService *job.JobService
}

func NewTurnController(aiService *ai.AIService, ttsService *tts.TTSService, sttService *stt.STTService, jobService *job.JobService) *TurnController {
	return &TurnController{aiService: aiService, ttsService: ttsService, sttService: sttService, jobService: jobService}
}

type turnCompletion struct {
	Type    string                      `json:"type"`
	Target  string                      `json:"target"`
	Value   string                      `json:"value"`
	Query   string                      `json:"query"`
	Text    string                      `json:"text"`
	Plan    []string                    `json:"plan"`
	Steps   []models.TeachStep          `json:"steps"`
	Closing string                      `json:"closing"`
	Task    string                      `json:"task"`
	Blocks  []models.UIBlockInstruction `json:"blocks"`
	Summary string                      `json:"summary"`
}

type turnRequest struct {
	audio             []byte
	audioContentType  string
	aiProvider        string
	ttsProvider       string
	sttProvider       string
	contextRaw        string
	browserCtx        models.BrowserContext
	historySummary    string
	recentTurns       []models.ConversationTurn
	teachContext      *models.TeachContext
	lastInteraction   *models.LastInteraction
	plan              []string
	gestureCandidates []models.GestureCandidate
	pendingReply      *models.PendingReply
	pendingJobID      int64
	proactive         bool
}

func bindOptionalJSONForm(c *gin.Context, field string, dest any) (present bool, err error) {
	raw := c.PostForm(field)
	if raw == "" {
		return false, nil
	}
	return true, json.Unmarshal([]byte(raw), dest)
}

func parseTurnRequest(c *gin.Context) (req turnRequest, ok bool) {
	req.proactive = c.PostForm("proactive") == "true"

	if !req.proactive {
		fileHeader, err := c.FormFile("audio")
		if err != nil {
			response.Fail(c, http.StatusBadRequest, "missing audio file")
			return req, false
		}
		file, err := fileHeader.Open()
		if err != nil {
			response.Fail(c, http.StatusBadRequest, "could not open audio file")
			return req, false
		}
		defer file.Close()

		audio, err := io.ReadAll(file)
		if err != nil {
			response.Fail(c, http.StatusBadRequest, "could not read audio file")
			return req, false
		}
		req.audio = audio
		req.audioContentType = fileHeader.Header.Get("Content-Type")
	}

	req.aiProvider = c.PostForm("aiProvider")
	if req.aiProvider == "" {
		req.aiProvider = "claude-cli"
	}

	req.contextRaw = c.PostForm("context")
	if err := json.Unmarshal([]byte(req.contextRaw), &req.browserCtx); err != nil {
		global.Logger.Warn("context parse failed",
			"contextBytes", len(req.contextRaw),
			"contextPreview", previewString(req.contextRaw, 200),
			"error", err.Error(),
		)
		response.Fail(c, http.StatusBadRequest, "context is required and must be valid BrowserContext JSON")
		return req, false
	}

	req.historySummary = c.PostForm("historySummary")

	if _, err := bindOptionalJSONForm(c, "recentTurns", &req.recentTurns); err != nil {
		response.Fail(c, http.StatusBadRequest, "recentTurns must be a valid JSON array of {user, bui} turns")
		return req, false
	}

	var tctx models.TeachContext
	if present, err := bindOptionalJSONForm(c, "teachContext", &tctx); err != nil {
		response.Fail(c, http.StatusBadRequest, "teachContext must be valid JSON")
		return req, false
	} else if present {
		req.teachContext = &tctx
	}

	var li models.LastInteraction
	if present, err := bindOptionalJSONForm(c, "lastInteraction", &li); err != nil {
		response.Fail(c, http.StatusBadRequest, "lastInteraction must be valid JSON")
		return req, false
	} else if present {
		req.lastInteraction = &li
	}

	if _, err := bindOptionalJSONForm(c, "plan", &req.plan); err != nil {
		response.Fail(c, http.StatusBadRequest, "plan must be a valid JSON array of strings")
		return req, false
	}

	if _, err := bindOptionalJSONForm(c, "gestureCandidates", &req.gestureCandidates); err != nil {
		response.Fail(c, http.StatusBadRequest, "gestureCandidates must be a valid JSON array of candidate objects")
		return req, false
	}

	var pr models.PendingReply
	if present, err := bindOptionalJSONForm(c, "pendingReply", &pr); err != nil {
		response.Fail(c, http.StatusBadRequest, "pendingReply must be valid JSON")
		return req, false
	} else if present {
		req.pendingReply = &pr
	}

	if raw := c.PostForm("pendingJobId"); raw != "" {
		id, err := strconv.ParseInt(raw, 10, 64)
		if err != nil {
			response.Fail(c, http.StatusBadRequest, "pendingJobId must be a valid integer")
			return req, false
		}
		req.pendingJobID = id
	}

	req.ttsProvider = c.PostForm("ttsProvider")
	req.sttProvider = c.PostForm("sttProvider")

	return req, true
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

	c.Writer.Header().Set("Content-Type", "text/event-stream")
	c.Writer.Header().Set("Cache-Control", "no-cache")
	c.Writer.Header().Set("Connection", "keep-alive")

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

	composedMessage := prompt.ComposeActionPrompt(transcript, req.browserCtx, req.historySummary, req.recentTurns, req.teachContext, req.lastInteraction, req.plan, req.gestureCandidates, req.pendingReply, pendingJob, agentsBusy)
	global.Logger.Info("composed turn prompt",
		"elapsedMs", time.Since(start).Milliseconds(),
		"promptVersion", prompt.ActionPromptVersion,
		"aiProvider", req.aiProvider,
		"contextBytes", len(req.contextRaw),
		"promptBytes", len(composedMessage),
		"gestureCandidateCount", len(req.gestureCandidates),
		"historySummaryBytes", len(req.historySummary),
		"recentTurnCount", len(req.recentTurns),
		"hasPendingReply", req.pendingReply != nil,
		"proactive", req.proactive,
	)

	sentenceCh := make(chan string, 4)
	blocksCh := make(chan []models.UIBlockInstruction, 1)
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
		content, completionErr = tc.aiService.Complete(ctx, req.aiProvider, prompt.ActionSystemInstruction, composedMessage, prompt.ActionResponseSchema, onDelta)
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

		case blocks := <-blocksCh:
			blocksLiveHandled = true
			blocksExpected = len(blocks)
			blocksEmittedCount, pendingReveals = tc.emitBlocks(c, blocks)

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
		global.Logger.Error("turn failed at llm stage", "elapsedMs", time.Since(start).Milliseconds(), "error", completionErr.Error())
		tc.emit(c, "error", models.ErrorEvent{Stage: "llm", Message: completionErr.Error()})
		if !realSentenceSpoken {
			tc.speakSentence(c, ctx, req.ttsProvider, sentenceIndex, modelFailureLine, start)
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
				parseFailed = true
			}
		}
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
		tc.emit(c, "action", models.ActionEvent{
			Type:    parsed.Type,
			Target:  parsed.Target,
			Value:   parsed.Value,
			Query:   parsed.Query,
			Plan:    parsed.Plan,
			Steps:   parsed.Steps,
			Closing: parsed.Closing,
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

var fillerLines = []string{
	"One sec, working on it.",
	"On it!",
	"Give me just a moment.",
	"Okay, let's see...",
	"Working on that now.",
}

func pickFiller() string {
	return fillerLines[mathrand.Intn(len(fillerLines))]
}

func backgroundTaskAssignedLine(agentName string) string {
	lines := []string{
		agentName + "'s on it, I'll let you know when it's ready.",
		"Sending this over to " + agentName + " now, back in a bit with the result.",
		agentName + " just picked this up, I'll follow up once it's done.",
	}
	return lines[mathrand.Intn(len(lines))]
}

const allAgentsBusyLine = "Ah, all my helpers are tied up right now, give it a minute and try again?"

const modelFailureLine = "Ugh, my brain just blanked on that one, mind asking again?"
const jobSubmissionFailureLine = "Ah, I couldn't get that started, mind trying again in a bit?"

func (tc *TurnController) handleBackgroundTask(c *gin.Context, ctx context.Context, req turnRequest, userID int64, parsed turnCompletion, sentenceIndex int, start time.Time, pendingJobStatus *models.PendingJobStatus) {
	if parsed.Task != "download_markdown" {
		global.Logger.Warn("unsupported background task requested", "task", parsed.Task)
		tc.emit(c, "error", models.ErrorEvent{Stage: "job", Message: "unsupported background task"})
		tc.speakSentence(c, ctx, req.ttsProvider, sentenceIndex, modelFailureLine, start)
		sentenceIndex++
		tc.emit(c, "done", models.DoneEvent{TotalSentences: sentenceIndex, Summary: parsed.Summary, PendingJob: pendingJobStatus})
		return
	}

	j, err := tc.jobService.SubmitDownloadMarkdown(ctx, userID, req.browserCtx.URL, req.browserCtx.Title, req.browserCtx.PrimaryContent, "")
	if errors.Is(err, job.ErrAllAgentsBusy) {
		global.Logger.Warn("model chose background_task while all agents busy", "elapsedMs", time.Since(start).Milliseconds())
		tc.speakSentence(c, ctx, req.ttsProvider, sentenceIndex, allAgentsBusyLine, start)
		sentenceIndex++
		tc.emit(c, "done", models.DoneEvent{TotalSentences: sentenceIndex, Summary: parsed.Summary, PendingJob: pendingJobStatus})
		return
	}
	if err != nil {
		global.Logger.Error("failed to submit background task", "error", err.Error())
		tc.emit(c, "error", models.ErrorEvent{Stage: "job", Message: err.Error()})
		tc.speakSentence(c, ctx, req.ttsProvider, sentenceIndex, jobSubmissionFailureLine, start)
		sentenceIndex++
		tc.emit(c, "done", models.DoneEvent{TotalSentences: sentenceIndex, PendingJob: pendingJobStatus})
		return
	}

	tc.speakSentence(c, ctx, req.ttsProvider, sentenceIndex, backgroundTaskAssignedLine(j.AgentName), start)
	sentenceIndex++

	global.Logger.Info("turn done (background_task)", "elapsedMs", time.Since(start).Milliseconds(), "agentName", j.AgentName, "jobId", j.ID)
	tc.emit(c, "action", models.ActionEvent{
		Type:      "background_task",
		AgentName: j.AgentName,
		JobID:     j.ID,
		TaskType:  j.Type,
	})
	tc.emit(c, "done", models.DoneEvent{TotalSentences: sentenceIndex, Summary: parsed.Summary, PendingJob: pendingJobStatus})
}

func (tc *TurnController) speakSentence(c *gin.Context, ctx context.Context, ttsProvider string, index int, text string, turnStart time.Time) {
	ttsStart := time.Now()
	audioOut, mime, err := tc.ttsService.Synthesize(ctx, ttsProvider, text, "")
	if index == 0 {
		global.Logger.Info("first tts done",
			"ttsMs", time.Since(ttsStart).Milliseconds(),
			"elapsedMs", time.Since(turnStart).Milliseconds(),
		)
	}
	if err != nil {
		tc.emit(c, "error", models.ErrorEvent{Stage: "tts", Message: err.Error()})
		return
	}

	tc.emit(c, "reply.sentence", models.ReplySentenceEvent{Index: index, Text: text})
	tc.emit(c, "audio.chunk", models.AudioChunkEvent{
		SentenceIndex: index,
		Seq:           0,
		Mime:          mime,
		B64:           base64.StdEncoding.EncodeToString(audioOut),
	})
}

type pendingBlockReveal struct {
	id            string
	afterSentence int
	revealed      bool
}

func (tc *TurnController) emitBlocks(c *gin.Context, blocks []models.UIBlockInstruction) (emitted int, reveals []pendingBlockReveal) {
	for _, b := range blocks {
		id := newBlockID()
		if tc.emitUIBlock(c, id, b) {
			emitted++
			reveals = append(reveals, pendingBlockReveal{id: id, afterSentence: b.AfterSentence})
		}
	}
	return emitted, reveals
}

func (tc *TurnController) emitUIBlock(c *gin.Context, id string, b models.UIBlockInstruction) bool {
	switch b.Kind {
	case "component":
		spec, ok := uicomponent.Lookup(b.Component)
		if !ok {
			global.Logger.Warn("model named an unregistered ui block component, dropping", "blockId", id, "component", b.Component)
			return false
		}
		if b.Caption == "" {
			global.Logger.Warn("component ui block missing caption, dropping", "blockId", id, "component", b.Component)
			return false
		}

		normalized, err := spec.Validate(b.Data)
		if err != nil {
			global.Logger.Warn("model's ui block data failed validation, dropping", "blockId", id, "component", b.Component, "error", err.Error(), "dataPreview", previewString(string(b.Data), 500))
			return false
		}

		global.Logger.Info("ui block validated and emitted", "blockId", id, "kind", "component", "component", b.Component)
		tc.emit(c, "ui.block", models.UIBlockEvent{ID: id, Kind: "component", Component: b.Component, Data: normalized, Caption: b.Caption})
		return true

	case "text":
		if b.Text == "" {
			global.Logger.Warn("text ui block has empty text, dropping", "blockId", id)
			return false
		}

		global.Logger.Info("ui block validated and emitted", "blockId", id, "kind", "text")
		tc.emit(c, "ui.block", models.UIBlockEvent{ID: id, Kind: "text", Text: b.Text})
		return true

	default:
		global.Logger.Warn("model produced an unrecognized ui block kind, dropping", "blockId", id, "kind", b.Kind)
		return false
	}
}

func appendUIDropNotice(summary string) string {
	notice := "At least one visual intended for this turn failed validation and was not actually shown to the user."
	if summary == "" {
		return notice
	}
	return summary + " " + notice
}

func newBlockID() string {
	buf := make([]byte, 8)
	if _, err := rand.Read(buf); err != nil {
		return strconv.FormatInt(time.Now().UnixNano(), 36)
	}
	return hex.EncodeToString(buf)
}

func (tc *TurnController) emit(c *gin.Context, event string, payload any) {
	c.SSEvent(event, payload)
	c.Writer.Flush()
}

func previewString(s string, n int) string {
	if len(s) <= n {
		return s
	}
	return s[:n] + "…"
}
