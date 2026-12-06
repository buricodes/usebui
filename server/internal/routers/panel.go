package routers

import (
	"server-bui/internal/controller"
	"server-bui/internal/middlewares"

	"github.com/gin-gonic/gin"
)

func registerPanelRoutes(router *gin.RouterGroup, controllers *controller.Container, middlewares *middlewares.Container) {
	router.POST("/panel", middlewares.ClerkAuth, middlewares.Heavy, middlewares.FullQuality, controllers.Panel)
}
