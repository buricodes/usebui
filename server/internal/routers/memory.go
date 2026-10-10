package routers

import (
	"server-bui/internal/controller"
	"server-bui/internal/middlewares"

	"github.com/gin-gonic/gin"
)

func registerMemoryRoutes(router *gin.RouterGroup, controllers *controller.Container, middlewares *middlewares.Container) {
	router.GET("/memories", middlewares.ClerkAuth, controllers.ListMemories)
	router.DELETE("/memories/:id", middlewares.ClerkAuth, controllers.DeleteMemory)
}
