package middlewares

import (
	"net/http"
	"strings"

	"github.com/clerk/clerk-sdk-go/v2/jwt"
	"github.com/gin-gonic/gin"

	"server-bui/global"
	"server-bui/internal/repo"
	"server-bui/internal/service/user"
	"server-bui/pkg/response"
)

const ContextUserKey = "user"

func ClerkAuth(userService *user.UserService) gin.HandlerFunc {
	return func(c *gin.Context) {
		token := bearerToken(c.GetHeader("Authorization"))
		if token == "" {
			response.Fail(c, http.StatusUnauthorized, "missing session token")
			c.Abort()
			return
		}

		claims, err := jwt.Verify(c.Request.Context(), &jwt.VerifyParams{Token: token})
		if err != nil {
			response.Fail(c, http.StatusUnauthorized, "invalid session token")
			c.Abort()
			return
		}

		dbUser, err := userService.GetByClerkID(c.Request.Context(), claims.Subject)
		if err != nil {
			global.Logger.Warn("clerk session verified but no matching user row", "clerkId", claims.Subject, "error", err.Error())
			response.Fail(c, http.StatusUnauthorized, "unknown user")
			c.Abort()
			return
		}

		global.Logger.Info("request authenticated via clerk session", "clerkId", claims.Subject)
		c.Set(ContextUserKey, dbUser)
		c.Next()
	}
}

func bearerToken(header string) string {
	const prefix = "Bearer "
	if !strings.HasPrefix(header, prefix) {
		return ""
	}
	return strings.TrimSpace(strings.TrimPrefix(header, prefix))
}

func UserFromContext(c *gin.Context) (repo.User, bool) {
	value, ok := c.Get(ContextUserKey)
	if !ok {
		return repo.User{}, false
	}
	dbUser, ok := value.(repo.User)
	return dbUser, ok
}
