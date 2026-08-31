package routers

import (
	"server-bui/internal/controller"
	"server-bui/internal/middlewares"

	"github.com/gin-gonic/gin"
)

func registerHealthRoutes(router *gin.RouterGroup, controllers *controller.Container, middlewares *middlewares.Container) {
	router.GET("/health", controllers.Health)
	router.POST("/complete", middlewares.ClerkAuth,controllers.Complete)
	router.GET("/availability", controllers.Availability)
}