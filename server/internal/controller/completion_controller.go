package controller

import (
	"net/http"
	"strings"
	"time"

	"github.com/gin-gonic/gin"

	"server-bui/global"
	"server-bui/internal/models"
	"server-bui/internal/prompt"
	"server-bui/internal/service/ai"
	"server-bui/pkg/response"
)

type CompletionController struct {
	service *ai.AIService
}

func NewCompletionController(service *ai.AIService) *CompletionController {
	return &CompletionController{service: service}
}

const fieldValueProvider = "claude-api-fast"
const fieldValueNone = "NONE"

func (cc *CompletionController) FieldValue(c *gin.Context) {
	var req models.FieldValueRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		response.Fail(c, http.StatusBadRequest, "invalid field value request: "+err.Error())
		return
	}

	start := time.Now()
	message := prompt.ComposeFieldValueMessage(prompt.FieldValueInput{
		Goal:        req.Goal,
		UserWords:   req.UserWords,
		FieldLabel:  req.FieldLabel,
		Placeholder: req.Placeholder,
		FieldKind:   req.FieldKind,
		Values:      req.Values,
	})
	content, err := cc.service.Complete(c.Request.Context(), fieldValueProvider, prompt.FieldValueSystemInstruction, message, 0, nil, nil)
	if err != nil {
		failWith(c, "field-value", err)
		return
	}

	value := strings.Trim(strings.TrimSpace(content), "\"")
	if value == fieldValueNone {
		value = ""
	}
	global.Logger.Info("field value",
		"promptVersion", prompt.FieldValuePromptVersion,
		"field", req.FieldLabel,
		"hasValue", value != "",
		"elapsedMs", time.Since(start).Milliseconds(),
	)
	response.OK(c, models.FieldValueResponse{Value: value})
}
