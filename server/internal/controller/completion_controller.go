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
	"server-bui/pkg/jsonutil"
	"server-bui/pkg/response"
)

type CompletionController struct {
	service *ai.AIService
}

func NewCompletionController(service *ai.AIService) *CompletionController {
	return &CompletionController{service: service}
}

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
		Options:     req.Options,
		Range:       req.Range,
		FormValues:  req.FormValues,
		Progress:    req.Progress,
	})
	content, err := cc.service.Fast.Complete(c.Request.Context(), prompt.FieldValueSystemInstruction, message, 0, nil, nil)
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

func (cc *CompletionController) FillPlan(c *gin.Context) {
	var req models.FillPlanRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		response.Fail(c, http.StatusBadRequest, "invalid fill plan request: "+err.Error())
		return
	}

	start := time.Now()
	message := prompt.ComposeFillPlanMessage(prompt.FillPlanInput{
		Goal:       req.Goal,
		UserWords:  req.UserWords,
		Values:     req.Values,
		Fields:     req.Fields,
		FormValues: req.FormValues,
		Progress:   req.Progress,
	})
	content, err := cc.service.Fast.Complete(c.Request.Context(), prompt.FillPlanSystemInstruction, message, 0, prompt.FillPlanSchema, nil)
	if err != nil {
		failWith(c, "fill-plan", err)
		return
	}
	var planned models.FillPlanResponse
	if err := jsonutil.DecodeLenient(content, &planned); err != nil {
		failWith(c, "fill-plan", err)
		return
	}
	fills := keepAskedFields(planned.Fills, req.Fields)
	global.Logger.Info("fill plan",
		"promptVersion", prompt.FillPlanPromptVersion,
		"fields", len(req.Fields),
		"filled", len(fills),
		"elapsedMs", time.Since(start).Milliseconds(),
	)
	response.OK(c, models.FillPlanResponse{Fills: fills})
}

func keepAskedFields(fills []models.FillPlanEntry, fields []models.FillPlanField) []models.FillPlanEntry {
	asked := make(map[string]models.FillPlanField, len(fields))
	for _, field := range fields {
		asked[field.Ref] = field
	}
	kept := []models.FillPlanEntry{}
	for _, fill := range fills {
		field, ok := asked[fill.Ref]
		value := strings.TrimSpace(fill.Value)
		if !ok || value == "" || value == fieldValueNone || !fitsOptions(value, field.Options) {
			continue
		}
		delete(asked, fill.Ref)
		kept = append(kept, models.FillPlanEntry{Ref: fill.Ref, Value: value})
	}
	return kept
}

func fitsOptions(value string, options []string) bool {
	if len(options) == 0 {
		return true
	}
	for _, option := range options {
		if option == value {
			return true
		}
	}
	return false
}

const maxTaskSteps = 6

func (cc *CompletionController) TaskSteps(c *gin.Context) {
	var req models.TaskStepsRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		response.Fail(c, http.StatusBadRequest, "invalid task steps request: "+err.Error())
		return
	}

	start := time.Now()
	message := prompt.ComposeTaskStepsMessage(prompt.TaskStepsInput{
		Goal:      req.Goal,
		UserWords: req.UserWords,
		Values:    req.Values,
	})
	content, err := cc.service.Fast.Complete(c.Request.Context(), prompt.TaskStepsSystemInstruction, message, 0, prompt.TaskStepsSchema, nil)
	if err != nil {
		failWith(c, "task-steps", err)
		return
	}
	var planned models.PlannedTaskSteps
	if err := jsonutil.DecodeLenient(content, &planned); err != nil {
		failWith(c, "task-steps", err)
		return
	}
	steps := usableSteps(planned, req.Goal)
	global.Logger.Info("task steps",
		"promptVersion", prompt.TaskStepsPromptVersion,
		"steps", len(steps),
		"elapsedMs", time.Since(start).Milliseconds(),
	)
	response.OK(c, models.TaskStepsResponse{Steps: steps})
}

func usableSteps(planned models.PlannedTaskSteps, goal string) []string {
	if planned.Results <= 1 {
		return []string{goal}
	}
	kept := []string{}
	for _, step := range planned.Steps {
		if step = strings.TrimSpace(step); step != "" {
			kept = append(kept, step)
		}
	}
	if len(kept) == 0 {
		return []string{goal}
	}
	if len(kept) > maxTaskSteps {
		kept = kept[:maxTaskSteps]
	}
	return kept
}
