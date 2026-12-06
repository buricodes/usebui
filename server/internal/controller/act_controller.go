package controller

import (
	"context"
	"net/http"

	"github.com/gin-gonic/gin"

	"server-bui/global"
	"server-bui/internal/middlewares"
	"server-bui/internal/models"
	"server-bui/internal/service/act"
	"server-bui/internal/service/anthropic"
	"server-bui/internal/service/plan"
	"server-bui/pkg/response"
)

type ActController struct {
	acts      *act.Service
	plans     *plan.Service
	liteModel string
}

func NewActController(acts *act.Service, plans *plan.Service, liteModel string) *ActController {
	return &ActController{acts: acts, plans: plans, liteModel: liteModel}
}

func (ac *ActController) withPlanModel(c *gin.Context, userID int64) context.Context {
	ctx := c.Request.Context()
	paid, err := ac.plans.OnPaidPlan(ctx, userID)
	if err != nil {
		global.Logger.Warn("act: plan check failed, using the lite model", "error", err.Error())
	}
	if paid && err == nil {
		return ctx
	}
	return anthropic.WithModel(ctx, ac.liteModel)
}

func (ac *ActController) spend(c *gin.Context, userID int64, req models.ActRequest) error {
	switch {
	case !ac.acts.RoundAllowed(req.Round):
		return nil
	case act.CountsAsQuestion(req):
		return ac.plans.QuestionAhead(c.Request.Context(), userID)
	}
	return ac.plans.AgentStep(c.Request.Context(), userID)
}

type sseActEmitter struct {
	c *gin.Context
}

func (e sseActEmitter) Emit(event models.ActEventName, payload any) {
	emitSSE(e.c, event, payload)
}

func (ac *ActController) Act(c *gin.Context) {
	var req models.ActRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		response.Fail(c, http.StatusBadRequest, "invalid act request: "+err.Error())
		return
	}
	models.CapContext(&req.Context)
	user, ok := middlewares.UserFromContext(c)
	if !ok {
		global.Logger.Error("act: no authenticated user in context despite ClerkAuth")
		response.Fail(c, http.StatusInternalServerError, "internal auth error")
		return
	}
	if err := ac.spend(c, user.ID, req); err != nil {
		middlewares.RefusePlan(c, err)
		return
	}
	startSSE(c)
	ac.acts.Run(ac.withPlanModel(c, user.ID), user.ID, req, sseActEmitter{c: c})
}
