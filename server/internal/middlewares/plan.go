package middlewares

import (
	"context"
	"errors"
	"net/http"

	"github.com/gin-gonic/gin"

	"server-bui/global"
	"server-bui/internal/service/anthropic"
	"server-bui/internal/service/plan"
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

func RefusePlan(c *gin.Context, err error) {
	switch {
	case errors.Is(err, plan.ErrLimitReached):
		response.Fail(c, http.StatusPaymentRequired, "no questions left on this plan")
	case errors.Is(err, plan.ErrTooMany):
		global.Logger.Warn("plan usage cap reached", "path", c.FullPath(), "error", err)
		response.Fail(c, http.StatusTooManyRequests, "too many requests, try again later")
	default:
		global.Logger.Error("plan check failed", "error", err)
		response.Fail(c, http.StatusServiceUnavailable, "could not check your plan")
	}
	c.Abort()
}
