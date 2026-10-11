package routers

import (
	"server-bui/internal/controller"
	"server-bui/internal/middlewares"

	"github.com/gin-gonic/gin"
)

func registerDecideRoutes(router *gin.RouterGroup, controllers *controller.Container, middlewares *middlewares.Container) {
	router.POST("/decide", middlewares.ClerkAuth, middlewares.PlanAllowed, controllers.Decide)
	router.POST("/discover/step", middlewares.ClerkAuth, middlewares.PlanAllowed, controllers.DiscoverStep)
	router.POST("/field-value", middlewares.ClerkAuth, middlewares.PlanAllowed, controllers.FieldValue)
	router.POST("/trace", middlewares.ClerkAuth, controllers.Trace)
}
