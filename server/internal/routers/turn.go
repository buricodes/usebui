package routers

import (
	"net/http"

	"github.com/gin-gonic/gin"

	"server-bui/pkg/apperr"
	"server-bui/pkg/response"
)

const updateLine = "There's a new version of Bui. Chrome updates it on its own within a few hours, or you can update it now from your extensions page."

func registerOldTurnRoute(router *gin.RouterGroup) {
	router.POST("/turn", func(c *gin.Context) {
		gone := apperr.FromStatus(http.StatusBadRequest, "old extension version")
		gone.Retryable = false
		gone.Message = updateLine
		response.Error(c, gone)
	})
}
