package routers

import (
	"server-bui/internal/controller"
	"server-bui/internal/middlewares"

	"github.com/gin-gonic/gin"
)

func registerSpeechRoutes(router *gin.RouterGroup, controllers *controller.Container, middlewares *middlewares.Container) {
	router.POST("/speech", middlewares.ClerkAuth, middlewares.Speech, controllers.Synthesize)
	router.GET("/speech/notice/:reason", controllers.Notice)
	router.POST("/stt/token", middlewares.ClerkAuth, middlewares.Listen, controllers.RealtimeToken)
	router.POST("/stt", middlewares.ClerkAuth, controllers.Transcribe)
}
