package controller

import (
	"errors"
	"net/http"

	"github.com/gin-gonic/gin"

	"server-bui/internal/models"
	"server-bui/internal/service/tts"
	"server-bui/pkg/response"
)

type SpeechController struct {
	service *tts.Service
}

func NewSpeechController(service *tts.Service) *SpeechController {
	return &SpeechController{service: service}
}

func (sc *SpeechController) Synthesize(c *gin.Context) {
	var req models.SpeechRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		response.Fail(c, http.StatusBadRequest, "invalid request body")
		return
	}

	audio, contentType, err := sc.service.Synthesize(c.Request.Context(), req.Provider, req.Text, req.Voice)
	if err != nil {
		status := http.StatusInternalServerError
		if errors.Is(err, tts.ErrUnknownProvider) {
			status = http.StatusBadRequest
		}
		response.Fail(c, status, err.Error())
		return
	}

	c.Data(http.StatusOK, contentType, audio)
}
