package controller

import (
	"io"
	"net/http"

	"github.com/gin-gonic/gin"

	"server-bui/internal/models"
	"server-bui/internal/service/stt"
	"server-bui/pkg/response"
)

type TranscriptionController struct {
	service *stt.STTService
}

func NewTranscriptionController(service *stt.STTService) *TranscriptionController {
	return &TranscriptionController{service: service}
}

func (tc *TranscriptionController) Transcribe(c *gin.Context) {
	fileHeader, err := c.FormFile("audio")
	if err != nil {
		response.Fail(c, http.StatusBadRequest, "missing audio file")
		return
	}

	file, err := fileHeader.Open()
	if err != nil {
		response.Fail(c, http.StatusBadRequest, "could not open audio file")
		return
	}
	defer file.Close()

	audio, err := io.ReadAll(file)
	if err != nil {
		response.Fail(c, http.StatusBadRequest, "could not read audio file")
		return
	}

	provider := c.PostForm("provider")
	contentType := fileHeader.Header.Get("Content-Type")

	text, languageCode, err := tc.service.Transcribe(c.Request.Context(), provider, audio, contentType)
	if err != nil {
		failWith(c, "transcribe", err)
		return
	}

	response.OK(c, models.TranscriptionResponse{Text: text, LanguageCode: languageCode})
}

func (tc *TranscriptionController) RealtimeToken(c *gin.Context) {
	token, err := tc.service.RealtimeToken(c.Request.Context(), c.Query("provider"))
	if err != nil {
		failWith(c, "realtime-token", err)
		return
	}
	response.OK(c, models.RealtimeTokenResponse{Token: token})
}
