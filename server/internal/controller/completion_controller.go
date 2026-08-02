package controller

import (
	"errors"
	"net/http"

	"github.com/gin-gonic/gin"

	"server-bui/internal/models"
	"server-bui/internal/service/ai"
	"server-bui/pkg/response"
)

type CompletionController struct {
	service *ai.Service
}

func NewCompletionController(service *ai.Service) *CompletionController {
	return &CompletionController{service: service}
}

func (cc *CompletionController) Complete(c *gin.Context) {
	var req models.CompletionRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		response.Fail(c, http.StatusBadRequest, "invalid request body")
		return
	}

	content, err := cc.service.Complete(c.Request.Context(), req.Provider, req.SystemInstruction, req.Message, req.Format)
	if err != nil {
		status := http.StatusInternalServerError
		if errors.Is(err, ai.ErrUnknownProvider) {
			status = http.StatusBadRequest
		}
		response.Fail(c, status, err.Error())
		return
	}

	response.OK(c, gin.H{"content": content})
}
