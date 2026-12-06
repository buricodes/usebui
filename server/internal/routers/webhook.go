package routers

import (
	"server-bui/internal/controller"

	"github.com/gin-gonic/gin"
)

func registerWebhookRoutes(router *gin.RouterGroup, controllers *controller.Container) {
	webhooks := router.Group("/webhooks")
	webhooks.POST("/clerk", controllers.ClerkWebhook)
	webhooks.POST("/dodo", controllers.PaymentProviderWebhook)
}
