package controller

import (
	"github.com/gin-gonic/gin"

	"server-bui/internal/service/ai"
	"server-bui/internal/service/stt"
	"server-bui/internal/service/tts"
	"server-bui/pkg/response"
)

type AvailabilityController struct {
	aiService  *ai.Service
	ttsService *tts.Service
	sttService *stt.Service
}

func NewAvailabilityController(aiService *ai.Service, ttsService *tts.Service, sttService *stt.Service) *AvailabilityController {
	return &AvailabilityController{aiService: aiService, ttsService: ttsService, sttService: sttService}
}

func (ac *AvailabilityController) Availability(c *gin.Context) {
	provider := c.Query("provider")
	// service disambiguates provider names that exist in more than one service (e.g. "elevenlabs"
	// is both a TTS and an STT provider, with different Available() semantics for each)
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
