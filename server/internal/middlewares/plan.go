package middlewares

import (
	"context"
	"errors"
	"net/http"

	"github.com/gin-gonic/gin"

	"server-bui/global"
	"server-bui/internal/service/anthropic"
	"server-bui/internal/service/plan"
	"server-bui/pkg/analytics"
	"server-bui/pkg/apperr"
	"server-bui/pkg/response"
)

type qualityCheck func(ctx context.Context, userID int64) (full bool, err error)

func PlanModel(check qualityCheck, liteModel string) gin.HandlerFunc {
	return func(c *gin.Context) {
		user, ok := UserFromContext(c)
		if !ok {
			return
		}
		full, err := check(c.Request.Context(), user.ID)
		if err != nil {
			RefusePlan(c, err)
			return
		}
		if !full {
			c.Request = c.Request.WithContext(anthropic.WithModel(c.Request.Context(), liteModel))
		}
	}
}

func PlanGate(check func(ctx context.Context, userID int64) error) gin.HandlerFunc {
	return func(c *gin.Context) {
		user, ok := UserFromContext(c)
		if !ok {
			return
		}
		if err := check(c.Request.Context(), user.ID); err != nil {
			RefusePlan(c, err)
		}
	}
}

var limitNames = map[error]string{
	plan.ErrLimitReached:  "questions",
	plan.ErrTaskStepsUsed: "task_steps",
	plan.ErrDailyVoice:    "daily_voice",
	plan.ErrTooMany:       "usage_cap",
}

func reportLimit(c *gin.Context, err error) {
	for known, name := range limitNames {
		if errors.Is(err, known) {
			analytics.Capture(c.Request.Context(), "plan_limit_hit", analytics.Props{"limit": name, "path": c.FullPath()})
			return
		}
	}
}

func RefusePlan(c *gin.Context, err error) {
	reportLimit(c, err)
	switch {
	case errors.Is(err, plan.ErrLimitReached):
		response.Fail(c, http.StatusPaymentRequired, "no questions left on this plan")
	case errors.Is(err, plan.ErrTaskStepsUsed):
		used := apperr.FromStatus(http.StatusTooManyRequests, "task steps used")
		used.Retryable = false
		used.Message = "That task used all the steps I get for one question. Ask me again and I'll carry on."
		response.Error(c, used)
	case errors.Is(err, plan.ErrDailyVoice):
		voice := apperr.FromStatus(http.StatusTooManyRequests, "daily voice allowance used")
		voice.Retryable = false
		voice.Message = "That's my voice allowance for today. It resets tomorrow, and you can still type to me."
		response.Error(c, voice)
	case errors.Is(err, plan.ErrTooMany):
		global.Logger.Warn("plan usage cap reached", "path", c.FullPath(), "error", err)
		response.Fail(c, http.StatusTooManyRequests, "too many requests, try again later")
	default:
		global.Logger.Error("plan check failed", "error", err)
		response.Fail(c, http.StatusServiceUnavailable, "could not check your plan")
	}
	c.Abort()
}
