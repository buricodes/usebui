package controller

import (
	"net/http"

	"github.com/gin-gonic/gin"

	"server-bui/internal/models"
	"server-bui/internal/service/trace"
	"server-bui/pkg/response"
)

type TraceController struct {
	traces *trace.Service
}

func NewTraceController(traces *trace.Service) *TraceController {
	return &TraceController{traces: traces}
}

func (tc *TraceController) Trace(c *gin.Context) {
	var req models.TraceRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		response.Fail(c, http.StatusBadRequest, "invalid trace request: "+err.Error())
		return
	}
	tc.traces.Event(req.TaskID, req.Event, req.Text)
	response.OK(c, gin.H{})
}
