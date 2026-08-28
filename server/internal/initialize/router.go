package initialize

import (
	"github.com/gin-gonic/gin"

	"server-bui/internal/routers"
	"server-bui/internal/service/ai"
	"server-bui/internal/service/job"
	"server-bui/internal/service/stt"
	"server-bui/internal/service/tts"
	"server-bui/internal/service/user"
)

func Routers(aiService *ai.Service, ttsService *tts.Service, sttService *stt.Service, userService *user.Service, jobService *job.Service) *gin.Engine {
	return routers.New(aiService, ttsService, sttService, userService, jobService)
}
