package controller

import (
	"encoding/base64"
	"net/http"
	"time"

	"github.com/gin-gonic/gin"

	"server-bui/global"
	"server-bui/internal/models"
	"server-bui/internal/prompt"
	"server-bui/internal/service/ai"
	"server-bui/pkg/jsonutil"
	"server-bui/pkg/response"
)

func (ac *AnnotateController) Locate(c *gin.Context) {
	var req models.LocateRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		response.Fail(c, http.StatusBadRequest, "invalid locate request: "+err.Error())
		return
	}
	image, err := base64.StdEncoding.DecodeString(req.Image)
	if err != nil || len(image) == 0 {
		response.Fail(c, http.StatusBadRequest, "invalid locate image")
		return
	}

	start := time.Now()
	content, err := ac.annotateService.Call(c.Request.Context(), ai.AnnotateCall{
		Label:  "locate",
		Model:  ac.annotateService.ReaderModel(),
		System: prompt.LocateSystem(req.Width, req.Height),
		Text: prompt.ComposeLocateMessage(prompt.LocateInput{
			UserWords: req.UserWords,
			Goal:      req.Goal,
			Steps:     req.Steps,
			Width:     req.Width,
			Height:    req.Height,
		}),
		Image:   &ai.AnnotateImage{Data: image, MediaType: "image/jpeg"},
		OneShot: true,
	}, nil)
	if err != nil {
		failWith(c, "locate", err)
		return
	}

	var result models.LocateResult
	if err := jsonutil.DecodeLenient(content, &result); err != nil {
		global.Logger.Warn("locate: unreadable model output", "error", err.Error())
	}
	if result.X < 0 || result.Y < 0 || result.X > req.Width || result.Y > req.Height {
		result = models.LocateResult{}
	}
	global.Logger.Info("locate",
		"promptVersion", prompt.LocatePromptVersion,
		global.UserText("goal", req.Goal),
		"found", result.Found,
		"action", result.Action,
		global.UserText("label", result.Label),
		"x", result.X,
		"y", result.Y,
		"elapsedMs", time.Since(start).Milliseconds(),
	)
	response.OK(c, result)
}
