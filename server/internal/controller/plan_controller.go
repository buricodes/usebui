package controller

import (
	"net/http"

	"github.com/gin-gonic/gin"

	"server-bui/global"
	"server-bui/internal/middlewares"
	"server-bui/internal/service/plan"
	"server-bui/pkg/response"
)

type PlanController struct {
	plans *plan.Service
}

func NewPlanController(plans *plan.Service) *PlanController {
	return &PlanController{plans: plans}
}

func (pc *PlanController) Plan(c *gin.Context) {
	user, ok := middlewares.UserFromContext(c)
	if !ok {
		response.Fail(c, http.StatusUnauthorized, "missing authenticated user")
		return
	}
	status, err := pc.plans.Status(c.Request.Context(), user.ID)
	if err != nil {
		global.Logger.Error("plan status failed", "error", err, "userId", user.ID)
		response.Fail(c, http.StatusServiceUnavailable, "could not check your plan")
		return
	}
	response.OK(c, status)
}
