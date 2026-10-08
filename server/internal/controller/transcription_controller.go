package controller

import (
	"github.com/gin-gonic/gin"

	"server-bui/internal/models"
	"server-bui/internal/service/elevenlabs"
	"server-bui/pkg/response"
)

type TranscriptionController struct {
	service *elevenlabs.Client
	prewarm func()
}

func NewTranscriptionController(service *elevenlabs.Client, prewarm func()) *TranscriptionController {
	return &TranscriptionController{service: service, prewarm: prewarm}
}

func (tc *TranscriptionController) RealtimeToken(c *gin.Context) {
	tc.prewarm()
	token, err := tc.service.RealtimeToken(c.Request.Context())
	if err != nil {
		failWith(c, "realtime-token", err)
		return
	}
	response.OK(c, models.RealtimeTokenResponse{Token: token})
}
