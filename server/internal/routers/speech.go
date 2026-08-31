package routers

import (
	"server-bui/internal/controller"
	"server-bui/internal/middlewares"

	"github.com/gin-gonic/gin"
)

func registerSpeechRoutes(router *gin.RouterGroup, controllers *controller.Container, middlewares *middlewares.Container) {
	router.GET("/speech", controllers.Synthesize)
	router.POST("/speech/unauthenticated-notice", middlewares.ClerkAuth, controllers.UnauthenticatedNotice)
	router.GET("/transcribe", controllers.Transcribe)
}
