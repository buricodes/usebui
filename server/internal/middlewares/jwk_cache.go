package middlewares

import (
	"context"
	"time"

	"github.com/clerk/clerk-sdk-go/v2"
	"github.com/clerk/clerk-sdk-go/v2/jwt"

	"server-bui/pkg/ttlcache"
)

const (
	jwkCacheTTL        = time.Hour
	jwkCacheMaxEntries = 16
)

type jwkCache struct {
	keys *ttlcache.Cache[string, *clerk.JSONWebKey]
}

func newJWKCache() *jwkCache {
	return &jwkCache{keys: ttlcache.New[string, *clerk.JSONWebKey](jwkCacheTTL, jwkCacheMaxEntries)}
}

func (c *jwkCache) get(ctx context.Context, keyID string) (*clerk.JSONWebKey, error) {
	if key, ok := c.keys.Get(keyID); ok {
		return key, nil
	}
	key, err := jwt.GetJSONWebKey(ctx, &jwt.GetJSONWebKeyParams{KeyID: keyID})
	if err != nil {
		return nil, err
	}
	c.keys.Put(keyID, key)
	return key, nil
}
