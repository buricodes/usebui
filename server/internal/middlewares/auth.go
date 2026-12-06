package middlewares

import (
	"context"
	"errors"
	"net/http"
	"strings"
	"time"

	"github.com/clerk/clerk-sdk-go/v2"
	"github.com/clerk/clerk-sdk-go/v2/jwt"
	"github.com/gin-gonic/gin"
	josejwt "github.com/go-jose/go-jose/v3/jwt"
	"github.com/jackc/pgx/v5"

	"server-bui/global"
	"server-bui/internal/repo"
	"server-bui/pkg/analytics"
	"server-bui/pkg/response"
)

const ContextUserKey = "user"

type userLookup func(ctx context.Context, clerkID string) (repo.User, error)

func ClerkAuth(lookup, syncFromClerk userLookup, keys *jwkCache, authorizedParties map[string]bool) gin.HandlerFunc {
	limit := perUserLimit()
	return func(c *gin.Context) {
		token := bearerToken(c.GetHeader("Authorization"))
		if token == "" {
			global.Logger.Warn("rejected request: no session token", "path", c.FullPath())
			response.Fail(c, http.StatusUnauthorized, "missing session token")
			c.Abort()
			return
		}

		claims, err := verifySession(c.Request.Context(), keys, token, authorizedParties)
		if err != nil {
			logRejectedToken(c.FullPath(), token, err)
			response.Fail(c, http.StatusUnauthorized, "invalid session token")
			c.Abort()
			return
		}

		dbUser, status, err := userFor(c.Request.Context(), lookup, syncFromClerk, claims.Subject)
		if err != nil {
			response.Fail(c, status, http.StatusText(status))
			c.Abort()
			return
		}

		global.Logger.Debug("request authenticated via clerk session", "clerkId", claims.Subject)
		c.Set(ContextUserKey, dbUser)
		c.Request = c.Request.WithContext(analytics.WithUser(c.Request.Context(), dbUser.ClerkID))
		if limit(c); c.IsAborted() {
			return
		}
		c.Next()
	}
}

func userFor(ctx context.Context, lookup, syncFromClerk userLookup, clerkID string) (repo.User, int, error) {
	dbUser, err := lookup(ctx, clerkID)
	if err == nil {
		return dbUser, http.StatusOK, nil
	}
	if !errors.Is(err, pgx.ErrNoRows) {
		global.Logger.Error("user lookup failed", "clerkId", clerkID, "error", err.Error())
		return repo.User{}, http.StatusServiceUnavailable, err
	}
	dbUser, err = syncFromClerk(ctx, clerkID)
	if err != nil {
		global.Logger.Warn("clerk session verified but no matching user row", "clerkId", clerkID, "error", err.Error())
		return repo.User{}, http.StatusUnauthorized, err
	}
	global.Logger.Info("created a missing user row from clerk", "clerkId", clerkID)
	return dbUser, http.StatusOK, nil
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
		params.AuthorizedPartyHandler = acceptsParty(authorizedParties)
	}
	return jwt.Verify(ctx, params)
}

func acceptsParty(authorizedParties map[string]bool) jwt.AuthorizedPartyHandler {
	return func(azp string) bool { return azp == "" || authorizedParties[azp] }
}

func logRejectedToken(path, token string, err error) {
	attrs := []any{"path", path, "error", err.Error()}
	if parsed, parseErr := josejwt.ParseSigned(token); parseErr == nil {
		var unverified struct {
			Azp string `json:"azp"`
			Exp int64  `json:"exp"`
			Iat int64  `json:"iat"`
		}
		if parsed.UnsafeClaimsWithoutVerification(&unverified) == nil {
			now := time.Now().Unix()
			attrs = append(attrs, "azp", unverified.Azp, "expiresInS", unverified.Exp-now, "issuedAgoS", now-unverified.Iat)
		}
	}
	global.Logger.Warn("rejected request: session token not accepted", attrs...)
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
