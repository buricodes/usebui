package controller

import (
	"github.com/gin-gonic/gin"

	"server-bui/internal/models"
)

func startSSE(c *gin.Context) {
	c.Writer.Header().Set("Content-Type", "text/event-stream")
	c.Writer.Header().Set("Cache-Control", "no-cache")
	c.Writer.Header().Set("Connection", "keep-alive")
}

func emitSSE[E models.TurnEventName | models.AnnotateEventName | models.PanelEventName | models.ActEventName | models.AgentEventName](c *gin.Context, event E, payload any) {
	c.SSEvent(string(event), payload)
	c.Writer.Flush()
}
