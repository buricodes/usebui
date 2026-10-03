package controller

import (
	"github.com/gin-gonic/gin"

	"server-bui/global"
	"server-bui/internal/models"
	"server-bui/pkg/apperr"
	"server-bui/pkg/response"
)

func failWith(c *gin.Context, scope string, err error) {
	e := classifyAndLog(scope, err)
	if e.Reason == apperr.ReasonCancelled {
		return
	}
	response.Error(c, e)
}

func emitError(c *gin.Context, stage models.ErrorStage, err error) *apperr.Error {
	e := classifyAndLog(string(stage), err)
	if e.Reason != apperr.ReasonCancelled {
		emitSSE(c, models.TurnEventNameError, models.ErrorEvent{Stage: stage, Message: e.Message, Info: e.Info})
	}
	return e
}

func classifyAndLog(scope string, err error) *apperr.Error {
	e := apperr.Classify(err)
	if e.Reason == apperr.ReasonCancelled {
		global.Logger.Info("request cancelled", "scope", scope)
		return e
	}
	global.Logger.Error("request failed", "scope", scope, "reason", e.Reason, "provider", e.Provider, "error", err.Error())
	return e
}
