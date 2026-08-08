package controller

import (
	"context"
	"encoding/base64"
	"encoding/json"
	"io"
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
}

type turnRequest struct {
	audio            []byte
	audioContentType string
	aiProvider       string
	ttsProvider      string
	sttProvider      string
	contextRaw       string
	browserCtx       models.BrowserContext
	history          []models.ConversationTurn
	teachContext     *models.TeachContext
	lastInteraction  *models.LastInteraction
	plan             []string
}

func parseTurnRequest(c *gin.Context) (req turnRequest, ok bool) {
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

	if raw := c.PostForm("history"); raw != "" {
		if err := json.Unmarshal([]byte(raw), &req.history); err != nil {
			response.Fail(c, http.StatusBadRequest, "history must be a valid JSON array of {user, bui} turns")
			return req, false
		}
	}

	if raw := c.PostForm("teachContext"); raw != "" {
		var tctx models.TeachContext
		if err := json.Unmarshal([]byte(raw), &tctx); err != nil {
			response.Fail(c, http.StatusBadRequest, "teachContext must be valid JSON")
			return req, false
		}
		req.teachContext = &tctx
	}

	if raw := c.PostForm("lastInteraction"); raw != "" {
		var li models.LastInteraction
		if err := json.Unmarshal([]byte(raw), &li); err != nil {
			response.Fail(c, http.StatusBadRequest, "lastInteraction must be valid JSON")
			return req, false
		}
		req.lastInteraction = &li
	}

	if raw := c.PostForm("plan"); raw != "" {
		if err := json.Unmarshal([]byte(raw), &req.plan); err != nil {
			response.Fail(c, http.StatusBadRequest, "plan must be a valid JSON array of strings")
			return req, false
		}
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

	transcript, _, err := tc.sttService.Transcribe(ctx, req.sttProvider, req.audio, req.audioContentType)
	if err != nil {
		tc.emit(c, "error", models.ErrorEvent{Stage: "stt", Message: err.Error()})
		return
	}
	global.Logger.Info("stt done", "elapsedMs", time.Since(start).Milliseconds(), "audioBytes", len(req.audio))
	tc.emit(c, "transcript.final", models.TranscriptEvent{Text: transcript})

	composedMessage := prompt.ComposeActionPrompt(transcript, req.browserCtx, req.history, req.teachContext, req.lastInteraction, req.plan)
	global.Logger.Info("composed turn prompt",
		"promptVersion", prompt.ActionPromptVersion,
		"aiProvider", req.aiProvider,
		"contextBytes", len(req.contextRaw),
		"promptBytes", len(composedMessage),
	)

	sentenceCh := make(chan string, 4)
	var content string
	var completionErr error

	tracker := newSentenceTracker(sentenceCh)
	firstTokenLogged := false
	onDelta := func(delta string) {
		if !firstTokenLogged {
			firstTokenLogged = true
			global.Logger.Info("first llm token", "elapsedMs", time.Since(start).Milliseconds())
		}
		tracker.onDelta(delta)
	}

	go func() {
		defer close(sentenceCh)
		content, completionErr = tc.aiService.Complete(ctx, req.aiProvider, prompt.ActionSystemInstruction, composedMessage, prompt.ActionResponseSchema, onDelta)
		tracker.flush()
	}()

	sentenceIndex := 0
	for sentence := range sentenceCh {
		if sentenceIndex == 0 {
			global.Logger.Info("first sentence ready", "elapsedMs", time.Since(start).Milliseconds())
		}
		tc.speakSentence(c, ctx, req.ttsProvider, sentenceIndex, sentence, start)
		sentenceIndex++
	}

	if completionErr != nil {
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
		global.Logger.Warn("model returned malformed JSON", "contentPreview", previewString(content, 500))
		tc.emit(c, "error", models.ErrorEvent{Stage: "llm", Message: "model returned malformed JSON"})
		tc.emit(c, "done", models.DoneEvent{TotalSentences: sentenceIndex})
		return
	}

	if parsed.Type != "" && parsed.Type != "reply" {
		tc.emit(c, "action", models.ActionEvent{
			Type:    parsed.Type,
			Target:  parsed.Target,
			Value:   parsed.Value,
			Query:   parsed.Query,
			Plan:    parsed.Plan,
			Steps:   parsed.Steps,
			Closing: parsed.Closing,
		})
		tc.emit(c, "done", models.DoneEvent{TotalSentences: 0})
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
	tc.emit(c, "done", models.DoneEvent{TotalSentences: sentenceIndex})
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
