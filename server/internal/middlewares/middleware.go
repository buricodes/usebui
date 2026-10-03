package middlewares

import (
	"os"
	"strings"

	"server-bui/global"
	"server-bui/internal/service"

	"github.com/gin-gonic/gin"
)

type Container struct {
	ClerkAuth      gin.HandlerFunc
	ClerkAuthFresh gin.HandlerFunc
	RequestLogger  gin.HandlerFunc
	CORS           gin.HandlerFunc
	BodyLimit      gin.HandlerFunc
}

func NewMiddlewareContainer(services *service.Container) *Container {
	keys := newJWKCache()
	parties := authorizedParties()
	sync := services.UserService.SyncFromClerk
	return &Container{
		ClerkAuth:      ClerkAuth(services.UserService.GetByClerkIDCached, sync, keys, parties),
		ClerkAuthFresh: ClerkAuth(services.UserService.GetByClerkID, sync, keys, parties),
		RequestLogger:  RequestLogger(),
		CORS:           CORS(),
		BodyLimit:      BodyLimit(),
	}
}

func authorizedParties() map[string]bool {
	parties := map[string]bool{}
	for _, party := range strings.Split(os.Getenv("CLERK_AUTHORIZED_PARTIES"), ",") {
		if party = strings.TrimSpace(party); party != "" {
			parties[party] = true
		}
	}
	if len(parties) == 0 {
		global.Logger.Warn("CLERK_AUTHORIZED_PARTIES is empty, session tokens are not checked for their origin")
	}
	return parties
}
