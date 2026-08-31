package controller

import (
	"github.com/gin-gonic/gin"

	"server-bui/internal/service/ai"
	"server-bui/internal/service/stt"
	"server-bui/internal/service/tts"
	"server-bui/pkg/response"
)

type AvailabilityController struct {
	aiService  *ai.AIService
	ttsService *tts.TTSService
	sttService *stt.STTService
}

func NewAvailabilityController(aiService *ai.AIService, ttsService *tts.TTSService, sttService *stt.STTService) *AvailabilityController {
	return &AvailabilityController{aiService: aiService, ttsService: ttsService, sttService: sttService}
}

func (ac *AvailabilityController) Availability(c *gin.Context) {
	provider := c.Query("provider")

	service := c.Query("service")
	ctx := c.Request.Context()

	var available bool
	switch service {
	case "ai":
		available = ac.aiService.Available(ctx, provider)
	case "tts":
		available = ac.ttsService.Available(ctx, provider)
	case "stt":
		available = ac.sttService.Available(ctx, provider)
	default:
		switch {
		case ac.aiService.Has(provider):
			available = ac.aiService.Available(ctx, provider)
		case ac.ttsService.Has(provider):
			available = ac.ttsService.Available(ctx, provider)
		case ac.sttService.Has(provider):
			available = ac.sttService.Available(ctx, provider)
		}
	}

	response.OK(c, gin.H{"available": available})
}
