package controller

import (
	"context"
	"encoding/base64"
	"encoding/json"
	"io"
	"math/rand"
	"net/http"
	"strings"
	"time"

	"github.com/gin-gonic/gin"

	"server-bui/global"
	"server-bui/internal/models"
	"server-bui/internal/prompt"
	"server-bui/internal/service/ai"
	"server-bui/internal/service/stt"
	"server-bui/internal/service/tts"
	"server-bui/pkg/response"
)

type TurnController struct {
	aiService  *ai.Service
	ttsService *tts.Service
	sttService *stt.Service
}

func NewTurnController(aiService *ai.Service, ttsService *tts.Service, sttService *stt.Service) *TurnController {
	return &TurnController{aiService: aiService, ttsService: ttsService, sttService: sttService}
}

type turnCompletion struct {
	Type    string             `json:"type"`
	Target  string             `json:"target"`
	Value   string             `json:"value"`
	Query   string             `json:"query"`
	Text    string             `json:"text"`
	Plan    []string           `json:"plan"`
	Steps   []models.TeachStep `json:"steps"`
	Closing string             `json:"closing"`
	Summary string             `json:"summary"`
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

	composedMessage := prompt.ComposeActionPrompt(transcript, req.browserCtx, req.historySummary, req.recentTurns, req.teachContext, req.lastInteraction, req.plan, req.gestureCandidates, req.pendingReply)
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
	var content string
	var completionErr error

	tracker := newSentenceTracker(sentenceCh)
	firstTokenLogged := false
	firstTokenSignal := make(chan struct{})
	onDelta := func(delta string) {
		if !firstTokenLogged {
			firstTokenLogged = true
			global.Logger.Info("first llm token", "elapsedMs", time.Since(start).Milliseconds())
			close(firstTokenSignal)
		}
		tracker.onDelta(delta)
	}

	go func() {
		defer close(sentenceCh)
		content, completionErr = tc.aiService.Complete(ctx, req.aiProvider, prompt.ActionSystemInstruction, composedMessage, prompt.ActionResponseSchema, onDelta)
		tracker.flush()
	}()

	sentenceIndex := 0
	realSentenceSpoken := false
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
		tc.emit(c, "done", models.DoneEvent{TotalSentences: sentenceIndex})
		return
	}

	var parsed turnCompletion
	var parseFailed bool
	if extracted := extractJSON(content); extracted != nil {
		if err := json.Unmarshal(extracted, &parsed); err != nil {
			if err := json.Unmarshal(repairUnescapedQuotes(extracted), &parsed); err != nil {
				parseFailed = true
			}
		}
	}

	if parseFailed {
		global.Logger.Warn("model returned malformed JSON", "elapsedMs", time.Since(start).Milliseconds(), "contentPreview", previewString(content, 500))
		tc.emit(c, "error", models.ErrorEvent{Stage: "llm", Message: "model returned malformed JSON"})
		tc.emit(c, "done", models.DoneEvent{TotalSentences: sentenceIndex})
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
		tc.emit(c, "done", models.DoneEvent{TotalSentences: sentenceIndex, Summary: parsed.Summary})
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

	global.Logger.Info("turn done", "elapsedMs", time.Since(start).Milliseconds(), "totalSentences", sentenceIndex)
	tc.emit(c, "done", models.DoneEvent{TotalSentences: sentenceIndex, Summary: parsed.Summary})
}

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

func extractJSON(raw string) []byte {
	start := strings.IndexByte(raw, '{')
	end := strings.LastIndexByte(raw, '}')
	if start == -1 || end == -1 || end < start {
		return nil
	}
	return []byte(raw[start : end+1])
}

func repairUnescapedQuotes(jsonLike []byte) []byte {
	var result []byte
	inString := false

	for i := 0; i < len(jsonLike); i++ {
		b := jsonLike[i]

		if b == '\\' && inString {
			result = append(result, b)
			if i+1 < len(jsonLike) {
				result = append(result, jsonLike[i+1])
				i++
			}
			continue
		}

		if b != '"' {
			result = append(result, b)
			continue
		}

		if !inString {
			inString = true
			result = append(result, b)
			continue
		}

		next := i + 1
		for next < len(jsonLike) && (jsonLike[next] == ' ' || jsonLike[next] == '\t' || jsonLike[next] == '\n' || jsonLike[next] == '\r') {
			next++
		}
		isRealEnd := next >= len(jsonLike) || strings.ContainsRune(",:}]", rune(jsonLike[next]))

		if isRealEnd {
			inString = false
			result = append(result, b)
		} else {
			result = append(result, '\\', '"')
		}
	}

	return result
}
