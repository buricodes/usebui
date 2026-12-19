package controller

import (
	"encoding/base64"
	"net/http"
	"strings"
	"time"

	"github.com/gin-gonic/gin"

	"server-bui/global"

	"server-bui/internal/middlewares"
	"server-bui/internal/models"
	"server-bui/internal/service/speech"
	"server-bui/pkg/response"
)

type TranscriptionController struct {
	service    speech.Listener
	prepareAct func(userID int64)
}

func NewTranscriptionController(service speech.Listener, prepareAct func(userID int64)) *TranscriptionController {
	return &TranscriptionController{service: service, prepareAct: prepareAct}
}

func (tc *TranscriptionController) RealtimeToken(c *gin.Context) {
	if user, ok := middlewares.UserFromContext(c); ok {
		go tc.prepareAct(user.ID)
	}
	token, err := tc.service.RealtimeToken(c.Request.Context())
	if err != nil {
		failWith(c, "realtime-token", err)
		return
	}
	response.OK(c, models.RealtimeTokenResponse{Token: token, Provider: tc.service.Provider()})
}

func (tc *TranscriptionController) Transcribe(c *gin.Context) {
	var req models.TranscribeRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		response.Fail(c, http.StatusBadRequest, "invalid transcribe request: "+err.Error())
		return
	}
	audio, err := base64.StdEncoding.DecodeString(req.Audio)
	if err != nil || len(audio) == 0 {
		response.Fail(c, http.StatusBadRequest, "invalid transcribe request: audio is not base64")
		return
	}
	started := time.Now()
	transcript, err := tc.service.Transcribe(c.Request.Context(), audio, req.ContentType)
	if err != nil {
		failWith(c, "transcribe", err)
		return
	}
	global.Logger.Info("stt fallback done", "elapsedMs", time.Since(started).Milliseconds(), "audioBytes", len(audio), global.UserText("transcript", transcript))
	response.OK(c, models.TranscribeResponse{Transcript: strings.TrimSpace(transcript)})
}
