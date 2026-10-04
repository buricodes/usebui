package middlewares

import (
	"context"
	"errors"
	"net/http"
	"strings"

	"github.com/clerk/clerk-sdk-go/v2"
	"github.com/clerk/clerk-sdk-go/v2/jwt"
	"github.com/gin-gonic/gin"
	josejwt "github.com/go-jose/go-jose/v3/jwt"
	"github.com/jackc/pgx/v5"

	"server-bui/global"
	"server-bui/internal/repo"
	"server-bui/pkg/response"
)

const ContextUserKey = "user"

type userLookup func(ctx context.Context, clerkID string) (repo.User, error)

func ClerkAuth(lookup, syncFromClerk userLookup, keys *jwkCache, authorizedParties map[string]bool) gin.HandlerFunc {
	return func(c *gin.Context) {
		token := bearerToken(c.GetHeader("Authorization"))
		if token == "" {
			response.Fail(c, http.StatusUnauthorized, "missing session token")
			c.Abort()
			return
		}

		claims, err := verifySession(c.Request.Context(), keys, token, authorizedParties)
		if err != nil {
			response.Fail(c, http.StatusUnauthorized, "invalid session token")
			c.Abort()
			return
		}

		dbUser, err := lookup(c.Request.Context(), claims.Subject)
		if errors.Is(err, pgx.ErrNoRows) {
			dbUser, err = syncFromClerk(c.Request.Context(), claims.Subject)
			if err == nil {
				global.Logger.Info("created a missing user row from clerk", "clerkId", claims.Subject)
			}
		}
		if err != nil {
			global.Logger.Warn("clerk session verified but no matching user row", "clerkId", claims.Subject, "error", err.Error())
			response.Fail(c, http.StatusUnauthorized, "unknown user")
			c.Abort()
			return
		}

		global.Logger.Debug("request authenticated via clerk session", "clerkId", claims.Subject)
		c.Set(ContextUserKey, dbUser)
		c.Next()
	}
}

func verifySession(ctx context.Context, keys *jwkCache, token string, authorizedParties map[string]bool) (*clerk.SessionClaims, error) {
	keyID, err := tokenKeyID(token)
	if err != nil {
		return nil, err
	}
	jwk, err := keys.get(ctx, keyID)
	if err != nil {
		global.Logger.Warn("clerk signing key fetch failed", "error", err.Error())
		return nil, err
	}
	params := &jwt.VerifyParams{Token: token, JWK: jwk}
	if len(authorizedParties) > 0 {
		params.AuthorizedPartyHandler = func(azp string) bool { return authorizedParties[azp] }
	}
	return jwt.Verify(ctx, params)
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
