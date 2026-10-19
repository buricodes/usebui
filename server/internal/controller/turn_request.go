package controller

import (
	"encoding/json"
	"net/http"
	"strconv"
	"strings"

	"github.com/gin-gonic/gin"

	"server-bui/global"
	"server-bui/internal/models"
	"server-bui/internal/service/turn"
	"server-bui/pkg/response"
)

func parseTurnPayload(c *gin.Context) (req turn.Request, ok bool) {
	raw := []byte(c.PostForm("payload"))
	var payload models.TurnPayload
	if err := json.Unmarshal(raw, &payload); err != nil {
		global.Logger.Warn("turn payload parse failed",
			"payloadBytes", len(raw),
			global.UserPreview("payloadPreview", string(raw), 200),
			"error", err.Error(),
		)
		response.Fail(c, http.StatusBadRequest, "payload is required and must be valid TurnPayload JSON")
		return req, false
	}
	models.CapTurnPayload(&payload)
	var sized struct {
		Context json.RawMessage `json:"context"`
	}
	_ = json.Unmarshal(raw, &sized)
	if len(sized.Context) == 0 || string(sized.Context) == "null" {
		response.Fail(c, http.StatusBadRequest, "payload.context is required")
		return req, false
	}

	req.Proactive = payload.Proactive
	req.Transcript = strings.TrimSpace(payload.Transcript)
	if payload.ClientSttMs > 0 {
		req.ClientSttMs = strconv.Itoa(payload.ClientSttMs)
	}
	if !req.Proactive && req.Transcript == "" {
		audio, ok := readFormFile(c, "audio", 0)
		if !ok {
			return req, false
		}
		req.Audio = audio.data
		req.AudioContentType = audio.contentType
	}
	req.ContextRaw = string(sized.Context)
	req.BrowserContext = payload.Context
	req.HistorySummary = payload.HistorySummary
	req.RecentTurns = payload.RecentTurns
	req.LastInteraction = payload.LastInteraction
	req.GestureCandidates = payload.GestureCandidates
	req.PendingReply = payload.PendingReply
	req.Activity = models.SpokenActivity{Journey: payload.Journey, PageChanges: payload.PageChanges}
	req.PendingJobID = payload.PendingJobID
	req.FollowUp = payload.FollowUp
	req.Panels = payload.Panels
	req.Device = payload.Device
	return req, true
}
