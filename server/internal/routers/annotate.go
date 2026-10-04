package routers

import (
	"server-bui/internal/controller"
	"server-bui/internal/middlewares"

	"github.com/gin-gonic/gin"
)

func registerAnnotateRoutes(router *gin.RouterGroup, controllers *controller.Container, middlewares *middlewares.Container) {
	router.POST("/annotate", middlewares.ClerkAuth, controllers.Annotate)
	router.POST("/locate", middlewares.ClerkAuth, controllers.Locate)
}
