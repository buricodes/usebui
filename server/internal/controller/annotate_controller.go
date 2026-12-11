package controller

import (
	"context"
	"encoding/json"
	"net/http"
	"os"
	"path/filepath"
	"strings"
	"time"

	"github.com/gin-gonic/gin"

	"server-bui/global"
	"server-bui/internal/annotation"
	"server-bui/internal/models"
	"server-bui/internal/prompt"
	"server-bui/internal/service/ai"
	"server-bui/internal/service/anthropic"
	"server-bui/internal/service/elevenlabs"
	"server-bui/pkg/analytics"
	"server-bui/pkg/response"
)

const (
	maxAnnotateImageBytes = 8 << 20
	annotateStepBuffer    = 16
)

type AnnotateController struct {
	annotateService *ai.AnnotateService
	elevenLabs      *elevenlabs.Client
}

func NewAnnotateController(annotateService *ai.AnnotateService, elevenLabs *elevenlabs.Client) *AnnotateController {
	return &AnnotateController{annotateService: annotateService, elevenLabs: elevenLabs}
}

func (ac *AnnotateController) Annotate(c *gin.Context) {
	start := time.Now()

	if !ac.annotateService.Available() {
		response.Fail(c, http.StatusServiceUnavailable, "annotate: no model api key configured")
		return
	}

	raw := []byte(c.PostForm("payload"))
	var payload models.AnnotatePayload
	if err := json.Unmarshal(raw, &payload); err != nil {
		response.Fail(c, http.StatusBadRequest, "payload is required and must be valid AnnotatePayload JSON")
		return
	}
	if payload.Context != nil {
		models.CapContext(payload.Context)
	}
	payload.Question = models.ClipQuestion(payload.Question)
	question := strings.TrimSpace(payload.Question)
	if question == "" {
		response.Fail(c, http.StatusBadRequest, "missing question")
		return
	}
	width, height := payload.ImageWidth, payload.ImageHeight
	if width <= 0 || height <= 0 {
		response.Fail(c, http.StatusBadRequest, "imageWidth and imageHeight must be positive integers")
		return
	}

	upload, ok := readFormFile(c, "image", maxAnnotateImageBytes)
	if !ok {
		return
	}
	image, mediaType := upload.data, upload.contentType
	if mediaType != "image/jpeg" && mediaType != "image/png" && mediaType != "image/webp" {
		response.Fail(c, http.StatusBadRequest, "image must be jpeg, png or webp")
		return
	}

	pageContext := ""
	contextRaw := ""
	if payload.Context != nil {
		pageContext = prompt.FormatBrowserContext(*payload.Context)
		if encoded, err := json.Marshal(payload.Context); err == nil {
			contextRaw = string(encoded)
		}
	}

	startSSE(c)
	ctx, meter := anthropic.WithMeter(c.Request.Context())

	var drawn []models.Annotation
	steps := make(chan models.AnnotateStep, annotateStepBuffer)
	spoken := make(chan struct{})
	go func() {
		defer close(spoken)
		ac.speakSteps(c, ctx, steps)
	}()
	assembler, stats, err := annotation.RunPipeline(ctx, ac.annotateService, annotation.PipelineInput{
		Question:    question,
		PageContext: pageContext,
		Image:       image,
		MediaType:   mediaType,
		Width:       width,
		Height:      height,
	}, func(step models.AnnotateStep) {
		drawn = append(drawn, step.Annotations...)
		if step.Index == 0 {
			global.Logger.Info("annotate first step ready", "elapsedMs", time.Since(start).Milliseconds(), "marks", len(step.Annotations))
		}
		steps <- step
	})
	close(steps)
	<-spoken
	analytics.Capture(c.Request.Context(), "drawing_made", analytics.Props{
		"ok":            err == nil,
		"ms":            time.Since(start).Milliseconds(),
		"first_step_ms": stats.FirstStepMs,
		"steps":         assembler.Steps(),
		"level":         annotation.DrawingLevel(drawn),
		"cost_usd":      meter.USD(),
	})
	if err != nil {
		global.Logger.Error("annotate failed", "elapsedMs", time.Since(start).Milliseconds(), "error", err.Error())
		emitError(c, "llm", err)
		return
	}

	global.Logger.Info("annotate done",
		"elapsedMs", time.Since(start).Milliseconds(),
		"firstStepMs", stats.FirstStepMs,
		"catalogMs", stats.CatalogMs,
		"regions", stats.Regions,
		"corrections", stats.Corrections,
		"promptVersion", prompt.AnnotatePromptVersion,
		"readerModel", ac.annotateService.ReaderModel(),
		"explainerModel", ac.annotateService.ExplainerModel(),
		"imageBytes", len(image),
		"imageWidth", width,
		"imageHeight", height,
		"hasPageContext", pageContext != "",
		"steps", assembler.Steps(),
		"level", annotation.DrawingLevel(drawn),
		"framesRejected", stats.FramesRejected,
		"framesRepaired", stats.FramesRepaired,
		"marksReceived", assembler.Report.Received,
		"dropped", assembler.Report.Dropped,
	)
	if global.Config.Annotate.SaveFixtures {
		saveFixture(question, image, mediaType, contextRaw)
	}
	emitSSE(c, models.AnnotateEventNameDone, models.AnnotateDoneEvent{Steps: assembler.Steps()})
}

func (ac *AnnotateController) speakSteps(c *gin.Context, ctx context.Context, steps <-chan models.AnnotateStep) {
	ttsFailureReported := false
	for step := range steps {
		event := models.AnnotateStepEvent{AnnotateStep: step}
		global.Logger.Info("annotate step", "index", step.Index, "marks", len(step.Annotations), global.UserText("text", step.Text))
		if step.Text != "" {
			mime, b64, _, err := ac.elevenLabs.SynthesizeBase64(ctx, step.Text)
			if err != nil {
				global.Logger.Warn("annotate: tts failed for step", "index", step.Index, "error", err.Error())
				if !ttsFailureReported {
					emitError(c, "tts", err)
					ttsFailureReported = true
				}
			}
			event.Mime, event.B64 = mime, b64
		}
		emitSSE(c, models.AnnotateEventNameStep, event)
	}
}

func saveFixture(question string, image []byte, mediaType, pageContext string) {
	dir := filepath.Join(global.Config.Logging.Dir, "annotate-fixtures", time.Now().Format("20060102-150405.000"))
	ext := ".jpg"
	switch mediaType {
	case "image/png":
		ext = ".png"
	case "image/webp":
		ext = ".webp"
	}
	if err := os.MkdirAll(dir, 0o755); err != nil {
		global.Logger.Warn("annotate: saving fixture", "error", err.Error())
		return
	}
	if err := os.WriteFile(filepath.Join(dir, "image"+ext), image, 0o644); err != nil {
		global.Logger.Warn("annotate: saving fixture image", "error", err.Error())
		return
	}
	if err := os.WriteFile(filepath.Join(dir, "question.txt"), []byte(question), 0o644); err != nil {
		global.Logger.Warn("annotate: saving fixture question", "error", err.Error())
	}
	if pageContext != "" {
		if err := os.WriteFile(filepath.Join(dir, "context.json"), []byte(pageContext), 0o644); err != nil {
			global.Logger.Warn("annotate: saving fixture context", "error", err.Error())
		}
	}
}
