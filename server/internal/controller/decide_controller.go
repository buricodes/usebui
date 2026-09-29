package controller

import (
	"net/http"
	"time"

	"github.com/gin-gonic/gin"

	"server-bui/global"
	"server-bui/internal/models"
	"server-bui/internal/service/ai"
	"server-bui/pkg/response"
)

type DecideController struct {
	jevService *ai.JevService
}

func NewDecideController(jevService *ai.JevService) *DecideController {
	return &DecideController{jevService: jevService}
}

func (dc *DecideController) Decide(c *gin.Context) {
	bindStart := time.Now()
	var req models.DecideRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		response.Fail(c, http.StatusBadRequest, "invalid decide request: "+err.Error())
		return
	}
	global.Logger.Info("decide request bound", "bindMs", time.Since(bindStart).Milliseconds(), "bytes", c.Request.ContentLength)

	result, err := dc.jevService.DecideNextAction(c.Request.Context(), req)
	if err != nil {
		failWith(c, "decide", err)
		return
	}

	response.OK(c, result)
}

func (dc *DecideController) Trace(c *gin.Context) {
	var req models.TraceRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		response.Fail(c, http.StatusBadRequest, "invalid trace request: "+err.Error())
		return
	}
	dc.jevService.TraceEvent(req.TaskID, req.Event, req.Text)
	response.OK(c, gin.H{})
}

func (dc *DecideController) DiscoverStep(c *gin.Context) {
	var req models.DiscoverStepRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		response.Fail(c, http.StatusBadRequest, "invalid discover request: "+err.Error())
		return
	}

	result, err := dc.jevService.DiscoverStep(c.Request.Context(), req)
	if err != nil && c.Request.Context().Err() != nil {
		return
	}
	if err != nil {
		failWith(c, "discover", err)
		return
	}

	response.OK(c, result)
}
