package routers

import (
	"server-bui/internal/controller"
	"server-bui/internal/middlewares"

	"github.com/gin-gonic/gin"
)

func registerSpeechRoutes(router *gin.RouterGroup, controllers *controller.Container, middlewares *middlewares.Container) {
	router.POST("/speech", controllers.Synthesize)
	router.GET("/speech/unauthenticated-notice", controllers.UnauthenticatedNotice)
	router.POST("/transcribe", controllers.Transcribe)
	router.POST("/stt/token", middlewares.ClerkAuth, controllers.RealtimeToken)
}
