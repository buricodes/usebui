package controller

import (
	"encoding/json"
	"net/http"
	"strconv"
	"strings"

	"github.com/gin-gonic/gin"

	"server-bui/global"
	"server-bui/internal/models"
	"server-bui/pkg/response"
)

type turnRequest struct {
	audio             []byte
	transcript        string
	clientSttMs       string
	audioContentType  string
	contextRaw        string
	browserCtx        models.BrowserContext
	historySummary    string
	recentTurns       []models.ConversationTurn
	lastInteraction   *models.LastInteraction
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
		audio, ok := readFormFile(c, "audio", 0)
		if !ok {
			return req, false
		}
		req.audio = audio.data
		req.audioContentType = audio.contentType
	}

	req.contextRaw = c.PostForm("context")
	if err := json.Unmarshal([]byte(req.contextRaw), &req.browserCtx); err != nil {
		global.Logger.Warn("context parse failed",
			"contextBytes", len(req.contextRaw),
			global.UserPreview("contextPreview", req.contextRaw, 200),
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

	return req, true
}
