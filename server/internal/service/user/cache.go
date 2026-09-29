package user

import (
	"sync"
	"time"

	"server-bui/internal/repo"
)

const (
	userCacheTTL        = 60 * time.Second
	userCacheMaxEntries = 1000
)

type cachedUser struct {
	user      repo.User
	expiresAt time.Time
}

type userCache struct {
	mu      sync.Mutex
	entries map[string]cachedUser
}

func newUserCache() *userCache {
	return &userCache{entries: map[string]cachedUser{}}
}

func (c *userCache) get(clerkID string) (repo.User, bool) {
	c.mu.Lock()
	defer c.mu.Unlock()
	entry, ok := c.entries[clerkID]
	if !ok {
		return repo.User{}, false
	}
	if time.Now().After(entry.expiresAt) {
		delete(c.entries, clerkID)
		return repo.User{}, false
	}
	return entry.user, true
}

func (c *userCache) put(clerkID string, user repo.User) {
	c.mu.Lock()
	defer c.mu.Unlock()
	now := time.Now()
	if len(c.entries) >= userCacheMaxEntries {
		for id, entry := range c.entries {
			if now.After(entry.expiresAt) {
				delete(c.entries, id)
			}
		}
		if len(c.entries) >= userCacheMaxEntries {
			c.entries = map[string]cachedUser{}
		}
	}
	c.entries[clerkID] = cachedUser{user: user, expiresAt: now.Add(userCacheTTL)}
}

func (c *userCache) forget(clerkID string) {
	c.mu.Lock()
	defer c.mu.Unlock()
	delete(c.entries, clerkID)
}
