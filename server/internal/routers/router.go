package routers

import (
	"github.com/gin-gonic/gin"

	"server-bui/internal/controller"
	"server-bui/internal/middlewares"
	"server-bui/internal/service"
)

func RegisterRoutes(services *service.Container, controllers *controller.Container, middlewares *middlewares.Container) *gin.Engine {
	router := gin.New()
	if err := router.SetTrustedProxies(nil); err != nil {
		panic(err)
	}
	router.Use(gin.Recovery(), middlewares.CORS, middlewares.RequestLogger, middlewares.BodyLimit)

	router.GET("/", func(c *gin.Context) {
		c.JSON(200, gin.H{"message": "server-bui is running"})
	})

	v1 := router.Group("/api/v1")

	registerHealthRoutes(v1, controllers, middlewares)
	registerPaymentRoutes(v1, controllers, middlewares)
	registerSpeechRoutes(v1, controllers, middlewares)
	registerTraceRoutes(v1, controllers, middlewares)
	registerActRoutes(v1, controllers, middlewares)
	registerAgentRoutes(v1, controllers, middlewares)
	registerAnnotateRoutes(v1, controllers, middlewares)
	registerPanelRoutes(v1, controllers, middlewares)
	registerMemoryRoutes(v1, controllers, middlewares)
	registerWebhookRoutes(v1, controllers)
	registerOldTurnRoute(v1)

	return router
}
