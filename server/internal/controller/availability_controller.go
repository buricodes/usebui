package controller

import (
	"github.com/gin-gonic/gin"

	"server-bui/internal/service/ai"
	"server-bui/internal/service/tts"
	"server-bui/pkg/response"
)

type AvailabilityController struct {
	aiService  *ai.Service
	ttsService *tts.Service
}

func NewAvailabilityController(aiService *ai.Service, ttsService *tts.Service) *AvailabilityController {
	return &AvailabilityController{aiService: aiService, ttsService: ttsService}
}

func (ac *AvailabilityController) Availability(c *gin.Context) {
	provider := c.Query("provider")
	ctx := c.Request.Context()

	var available bool
	switch {
	case ac.aiService.Has(provider):
		available = ac.aiService.Available(ctx, provider)
	case ac.ttsService.Has(provider):
		available = ac.ttsService.Available(ctx, provider)
	}

	response.OK(c, gin.H{"available": available})
}
