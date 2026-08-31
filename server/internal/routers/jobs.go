package routers

import (
	"server-bui/internal/controller"
	"server-bui/internal/middlewares"

	"github.com/gin-gonic/gin"
)

func registerJobRoutes(router *gin.RouterGroup, controllers *controller.Container, middlewares *middlewares.Container) {
	router.GET("/jobs/:id", middlewares.ClerkAuth, controllers.GetStatus)
	router.POST("/jobs/:id/deliver", middlewares.ClerkAuth, controllers.Deliver)
}
