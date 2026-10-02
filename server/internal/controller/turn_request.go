package controller

import (
	"encoding/json"
	"io"
	"net/http"
	"strconv"
	"strings"

	"github.com/gin-gonic/gin"

	"server-bui/global"
	"server-bui/internal/models"
	"server-bui/pkg/response"
	"server-bui/pkg/utils"
)

type turnRequest struct {
	audio             []byte
	transcript        string
	clientSttMs       string
	audioContentType  string
	aiProvider        string
	ttsProvider       string
	sttProvider       string
	contextRaw        string
	browserCtx        models.BrowserContext
	historySummary    string
	recentTurns       []models.ConversationTurn
	lastInteraction   *models.LastInteraction
	plan              []string
	gestureCandidates []models.GestureCandidate
	pendingReply      *models.PendingReply
	activity          models.SpokenActivity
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
	req.transcript = strings.TrimSpace(c.PostForm("transcript"))
	req.clientSttMs = c.PostForm("clientSttMs")

	if !req.proactive && req.transcript == "" {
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
		req.aiProvider = global.Config.Turn.DefaultAIProvider
		if req.aiProvider == "" {
			req.aiProvider = "claude-cli"
		}
	}

	req.contextRaw = c.PostForm("context")
	if err := json.Unmarshal([]byte(req.contextRaw), &req.browserCtx); err != nil {
		global.Logger.Warn("context parse failed",
			"contextBytes", len(req.contextRaw),
			"contextPreview", utils.Truncate(req.contextRaw, 200),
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

	if _, err := bindOptionalJSONForm(c, "pageChanges", &req.activity.PageChanges); err != nil {
		response.Fail(c, http.StatusBadRequest, "pageChanges must be a valid JSON array of page change objects")
		return req, false
	}

	if _, err := bindOptionalJSONForm(c, "journey", &req.activity.Journey); err != nil {
		response.Fail(c, http.StatusBadRequest, "journey must be a valid JSON array of page objects")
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
