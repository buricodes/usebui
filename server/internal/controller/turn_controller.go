package controller

import (
	"net/http"
	"time"

	"github.com/gin-gonic/gin"

	"server-bui/global"
	"server-bui/internal/middlewares"
	"server-bui/internal/models"
	"server-bui/internal/service/turn"
	"server-bui/pkg/apperr"
	"server-bui/pkg/response"
)

type TurnController struct {
	turns *turn.Service
}

func NewTurnController(turns *turn.Service) *TurnController {
	return &TurnController{turns: turns}
}

type sseTurnEmitter struct {
	c *gin.Context
}

func (e sseTurnEmitter) Emit(event models.TurnEventName, payload any) {
	emitSSE(e.c, event, payload)
}

func (e sseTurnEmitter) Error(stage models.ErrorStage, err error) *apperr.Error {
	return emitError(e.c, stage, err)
}

func (tc *TurnController) Turn(c *gin.Context) {
	start := time.Now()

	req, ok := parseTurnPayload(c)
	if !ok {
		return
	}
	req.Start = start

	authedUser, ok := middlewares.UserFromContext(c)
	if !ok {
		global.Logger.Error("turn: no authenticated user in context despite ClerkAuth")
		response.Fail(c, http.StatusInternalServerError, "internal auth error")
		return
	}
	req.UserID = authedUser.ID

	startSSE(c)
	tc.turns.Run(c.Request.Context(), req, sseTurnEmitter{c: c})
}
