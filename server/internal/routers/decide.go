package routers

import (
	"server-bui/internal/controller"
	"server-bui/internal/middlewares"

	"github.com/gin-gonic/gin"
)

func registerDecideRoutes(router *gin.RouterGroup, controllers *controller.Container, middlewares *middlewares.Container) {
	router.POST("/decide", middlewares.ClerkAuth, middlewares.AgentStep, controllers.Decide)
	router.POST("/discover/step", middlewares.ClerkAuth, middlewares.AgentStep, controllers.DiscoverStep)
	router.POST("/field-value", middlewares.ClerkAuth, middlewares.AgentStep, controllers.FieldValue)
	router.POST("/fill-plan", middlewares.ClerkAuth, middlewares.AgentStep, controllers.FillPlan)
	router.POST("/task-steps", middlewares.ClerkAuth, middlewares.AgentStep, controllers.TaskSteps)
	router.POST("/trace", middlewares.ClerkAuth, controllers.Trace)
}
