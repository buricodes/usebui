package middlewares

import (
	"context"
	"sync"
	"time"

	"github.com/clerk/clerk-sdk-go/v2"
	"github.com/clerk/clerk-sdk-go/v2/jwt"
)

const jwkCacheTTL = time.Hour

type cachedJWK struct {
	key       *clerk.JSONWebKey
	fetchedAt time.Time
}

type jwkCache struct {
	mu   sync.Mutex
	keys map[string]cachedJWK
}

func newJWKCache() *jwkCache {
	return &jwkCache{keys: map[string]cachedJWK{}}
}

func (c *jwkCache) get(ctx context.Context, keyID string) (*clerk.JSONWebKey, error) {
	c.mu.Lock()
	entry, ok := c.keys[keyID]
	c.mu.Unlock()
	if ok && time.Since(entry.fetchedAt) < jwkCacheTTL {
		return entry.key, nil
	}

	key, err := jwt.GetJSONWebKey(ctx, &jwt.GetJSONWebKeyParams{KeyID: keyID})
	if err != nil {
		return nil, err
	}

	c.mu.Lock()
	c.keys[keyID] = cachedJWK{key: key, fetchedAt: time.Now()}
	c.mu.Unlock()
	return key, nil
}
