package routers

import (
	"server-bui/internal/controller"
	"server-bui/internal/middlewares"

	"github.com/gin-gonic/gin"
)

func registerAgentRoutes(router *gin.RouterGroup, controllers *controller.Container, middlewares *middlewares.Container) {
	router.POST("/agents", middlewares.ClerkAuth, controllers.StartAgent)
	router.GET("/agents", middlewares.ClerkAuth, controllers.ListAgents)
	router.GET("/agents/:id/events", middlewares.ClerkAuth, controllers.AgentEvents)
	router.POST("/agents/:id/tell", middlewares.ClerkAuth, controllers.TellAgent)
	router.POST("/agents/:id/cancel", middlewares.ClerkAuth, controllers.CancelAgent)
	router.POST("/agents/:id/results", middlewares.ClerkAuth, controllers.AgentResult)
}
