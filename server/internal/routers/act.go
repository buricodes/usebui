package routers

import (
	"server-bui/internal/controller"
	"server-bui/internal/middlewares"

	"github.com/gin-gonic/gin"
)

func registerActRoutes(router *gin.RouterGroup, controllers *controller.Container, middlewares *middlewares.Container) {
	router.POST("/act", middlewares.ClerkAuth, controllers.Act)
}
