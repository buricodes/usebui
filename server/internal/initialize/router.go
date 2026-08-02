package initialize

import (
	"github.com/gin-gonic/gin"

	"server-bui/internal/routers"
	"server-bui/internal/service/ai"
	"server-bui/internal/service/tts"
)

func Routers(aiService *ai.Service, ttsService *tts.Service) *gin.Engine {
	return routers.New(aiService, ttsService)
}
