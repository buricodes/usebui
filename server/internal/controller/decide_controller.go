package controller

import (
	"net/http"

	"github.com/gin-gonic/gin"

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
	var req models.DecideRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		response.Fail(c, http.StatusBadRequest, "invalid decide request: "+err.Error())
		return
	}

	result, err := dc.jevService.DecideNextAction(c.Request.Context(), req)
	if err != nil {
		response.Fail(c, http.StatusInternalServerError, err.Error())
		return
	}

	response.OK(c, result)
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
		response.Fail(c, http.StatusInternalServerError, err.Error())
		return
	}

	response.OK(c, result)
}
