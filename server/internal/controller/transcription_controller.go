package controller

import (
	"github.com/gin-gonic/gin"

	"server-bui/internal/models"
	"server-bui/internal/service/elevenlabs"
	"server-bui/pkg/response"
)

type TranscriptionController struct {
	service *elevenlabs.Client
}

func NewTranscriptionController(service *elevenlabs.Client) *TranscriptionController {
	return &TranscriptionController{service: service}
}

func (tc *TranscriptionController) RealtimeToken(c *gin.Context) {
	token, err := tc.service.RealtimeToken(c.Request.Context())
	if err != nil {
		failWith(c, "realtime-token", err)
		return
	}
	response.OK(c, models.RealtimeTokenResponse{Token: token})
}
