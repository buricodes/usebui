package routers

import (
	"server-bui/internal/controller"
	"server-bui/internal/middlewares"

	"github.com/gin-gonic/gin"
)

func registerPaymentRoutes(router *gin.RouterGroup, controllers *controller.Container, middlewares *middlewares.Container) {
	router.POST("/checkout", middlewares.ClerkAuthFresh, controllers.Checkout)
	router.GET("/plan", middlewares.ClerkAuth, controllers.Plan)
}
