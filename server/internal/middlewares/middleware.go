package middlewares

import (
	"server-bui/internal/service"

	"github.com/gin-gonic/gin"
)

type Container struct {
	ClerkAuth     gin.HandlerFunc
	RequestLogger gin.HandlerFunc
	CORS          gin.HandlerFunc
}

func NewMiddlewareContainer(services *service.Container) *Container {
	return &Container{
		ClerkAuth:     ClerkAuth(services.UserService),
		RequestLogger: RequestLogger(),
		CORS:          CORS(),
	}
}