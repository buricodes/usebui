package middlewares

import (
	"net/http"
	"sync"
	"time"

	"github.com/gin-gonic/gin"

	"server-bui/global"
	"server-bui/pkg/response"
)

type allowance struct {
	perMinute float64
	burst     float64
}

var (
	steadyAllowance = allowance{perMinute: 240, burst: 120}
	routeAllowances = map[string]allowance{
		"/api/v1/panel":         {perMinute: 10, burst: 6},
		"/api/v1/turn":          {perMinute: 30, burst: 20},
		"/api/v1/annotate":      {perMinute: 30, burst: 20},
		"/api/v1/locate":        {perMinute: 30, burst: 20},
		"/api/v1/speech":        {perMinute: 20, burst: 10},
		"/api/v1/stt/token":     {perMinute: 10, burst: 5},
		"/api/v1/decide":        {perMinute: 60, burst: 30},
		"/api/v1/discover/step": {perMinute: 60, burst: 30},
		"/api/v1/field-value":   {perMinute: 30, burst: 15},
		"/api/v1/fill-plan":     {perMinute: 10, burst: 5},
		"/api/v1/task-steps":    {perMinute: 10, burst: 5},
	}
)

const maxBuckets = 50000

type bucket struct {
	tokens float64
	at     time.Time
}

type limiter struct {
	mu      sync.Mutex
	buckets map[string]bucket
}

func (l *limiter) allow(key string, rule allowance, now time.Time) bool {
	l.mu.Lock()
	defer l.mu.Unlock()
	if len(l.buckets) >= maxBuckets {
		l.buckets = map[string]bucket{}
	}
	b, seen := l.buckets[key]
	if !seen {
		b = bucket{tokens: rule.burst, at: now}
	}
	b.tokens = min(rule.burst, b.tokens+now.Sub(b.at).Minutes()*rule.perMinute)
	b.at = now
	allowed := b.tokens >= 1
	if allowed {
		b.tokens--
	}
	l.buckets[key] = b
	return allowed
}

func allowanceFor(route string) allowance {
	if rule, ok := routeAllowances[route]; ok {
		return rule
	}
	return steadyAllowance
}

func perUserLimit() func(c *gin.Context) {
	l := &limiter{buckets: map[string]bucket{}}
	return func(c *gin.Context) {
		user, ok := UserFromContext(c)
		if !ok {
			return
		}
		route := c.FullPath()
		if l.allow(user.ClerkID+" "+route, allowanceFor(route), time.Now()) {
			return
		}
		global.Logger.Warn("request limit reached", "clerkId", user.ClerkID, "route", route)
		response.Fail(c, http.StatusTooManyRequests, "too many requests, slow down")
		c.Abort()
	}
}
