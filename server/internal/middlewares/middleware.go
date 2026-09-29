package middlewares

import (
	"server-bui/internal/service"

	"github.com/gin-gonic/gin"
)

type Container struct {
	ClerkAuth      gin.HandlerFunc
	ClerkAuthFresh gin.HandlerFunc
	RequestLogger  gin.HandlerFunc
	CORS           gin.HandlerFunc
}

func NewMiddlewareContainer(services *service.Container) *Container {
	keys := newJWKCache()
	return &Container{
		ClerkAuth:      ClerkAuth(services.UserService, keys, false),
		ClerkAuthFresh: ClerkAuth(services.UserService, keys, true),
		RequestLogger:  RequestLogger(),
		CORS:           CORS(),
	}
}
