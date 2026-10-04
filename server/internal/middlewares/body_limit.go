package middlewares

import (
	"net/http"

	"github.com/gin-gonic/gin"

	"server-bui/pkg/response"
)

const (
	defaultBodyLimit = 2 << 20
	mediaBodyLimit   = 10 << 20
)

var mediaRoutes = map[string]bool{
	"/api/v1/turn":     true,
	"/api/v1/annotate": true,
	"/api/v1/locate":   true,
}

func BodyLimit() gin.HandlerFunc {
	return func(c *gin.Context) {
		limit := int64(defaultBodyLimit)
		if mediaRoutes[c.FullPath()] {
			limit = mediaBodyLimit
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
