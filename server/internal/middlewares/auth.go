package middlewares

import (
	"errors"
	"net/http"
	"strings"
	"time"

	"github.com/clerk/clerk-sdk-go/v2/jwt"
	"github.com/gin-gonic/gin"
	josejwt "github.com/go-jose/go-jose/v3/jwt"

	"server-bui/global"
	"server-bui/internal/repo"
	"server-bui/internal/service/user"
	"server-bui/pkg/response"
)

const ContextUserKey = "user"

func ClerkAuth(userService *user.UserService, keys *jwkCache, fresh bool) gin.HandlerFunc {
	return func(c *gin.Context) {
		verifyStart := time.Now()
		token := bearerToken(c.GetHeader("Authorization"))
		if token == "" {
			response.Fail(c, http.StatusUnauthorized, "missing session token")
			c.Abort()
			return
		}

		keyID, err := tokenKeyID(token)
		if err != nil {
			response.Fail(c, http.StatusUnauthorized, "invalid session token")
			c.Abort()
			return
		}
		jwk, err := keys.get(c.Request.Context(), keyID)
		if err != nil {
			global.Logger.Warn("clerk signing key fetch failed", "error", err.Error())
			response.Fail(c, http.StatusUnauthorized, "invalid session token")
			c.Abort()
			return
		}
		claims, err := jwt.Verify(c.Request.Context(), &jwt.VerifyParams{Token: token, JWK: jwk})
		if err != nil {
			response.Fail(c, http.StatusUnauthorized, "invalid session token")
			c.Abort()
			return
		}

		verifyMs := time.Since(verifyStart).Milliseconds()
		lookupStart := time.Now()
		var dbUser repo.User
		cached := false
		if fresh {
			dbUser, err = userService.GetByClerkID(c.Request.Context(), claims.Subject)
		} else {
			dbUser, cached, err = userService.GetByClerkIDCached(c.Request.Context(), claims.Subject)
		}
		if err != nil {
			global.Logger.Warn("clerk session verified but no matching user row", "clerkId", claims.Subject, "error", err.Error())
			response.Fail(c, http.StatusUnauthorized, "unknown user")
			c.Abort()
			return
		}

		global.Logger.Info("request authenticated via clerk session",
			"clerkId", claims.Subject,
			"cachedUser", cached,
			"verifyMs", verifyMs,
			"lookupMs", time.Since(lookupStart).Milliseconds(),
		)
		c.Set(ContextUserKey, dbUser)
		c.Next()
	}
}

func tokenKeyID(token string) (string, error) {
	parsed, err := josejwt.ParseSigned(token)
	if err != nil {
		return "", err
	}
	if len(parsed.Headers) == 0 || parsed.Headers[0].KeyID == "" {
		return "", errors.New("missing jwt kid header")
	}
	return parsed.Headers[0].KeyID, nil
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
