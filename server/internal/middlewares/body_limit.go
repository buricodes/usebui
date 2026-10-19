package middlewares

import (
	"net/http"

	"github.com/gin-gonic/gin"

	"server-bui/pkg/response"
)

const (
	smallBodyLimit   = 64 << 10
	defaultBodyLimit = 2 << 20
	mediaBodyLimit   = 10 << 20
)

var routeBodyLimits = map[string]int64{
	"/api/v1/turn":        mediaBodyLimit,
	"/api/v1/annotate":    mediaBodyLimit,
	"/api/v1/locate":      mediaBodyLimit,
	"/api/v1/field-value": smallBodyLimit,
	"/api/v1/fill-plan":   smallBodyLimit,
	"/api/v1/task-steps":  smallBodyLimit,
	"/api/v1/speech":      smallBodyLimit,
	"/api/v1/stt/token":   smallBodyLimit,
	"/api/v1/checkout":    smallBodyLimit,
}

func BodyLimit() gin.HandlerFunc {
	return func(c *gin.Context) {
		limit, ok := routeBodyLimits[c.FullPath()]
		if !ok {
			limit = defaultBodyLimit
		}
		if c.Request.ContentLength > limit {
			response.Fail(c, http.StatusRequestEntityTooLarge, "request body too large")
			c.Abort()
			return
		}
		c.Request.Body = http.MaxBytesReader(c.Writer, c.Request.Body, limit)
		c.Next()
	}
}
