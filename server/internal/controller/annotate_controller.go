package controller

import (
	"context"
	"encoding/json"
	"net/http"
	"os"
	"path/filepath"
	"strconv"
	"strings"
	"time"

	"github.com/gin-gonic/gin"

	"server-bui/global"
	"server-bui/internal/annotation"
	"server-bui/internal/models"
	"server-bui/internal/prompt"
	"server-bui/internal/service/ai"
	"server-bui/internal/service/elevenlabs"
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

	question := strings.TrimSpace(c.PostForm("question"))
	if question == "" {
		response.Fail(c, http.StatusBadRequest, "missing question")
		return
	}
	width, errW := strconv.Atoi(c.PostForm("imageWidth"))
	height, errH := strconv.Atoi(c.PostForm("imageHeight"))
	if errW != nil || errH != nil || width <= 0 || height <= 0 {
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
	if raw := c.PostForm("context"); raw != "" {
		var browserCtx models.BrowserContext
		if err := json.Unmarshal([]byte(raw), &browserCtx); err != nil {
			global.Logger.Warn("annotate: ignoring unreadable page context", "error", err.Error())
		} else {
			pageContext = prompt.FormatBrowserContext(browserCtx)
		}
	}

	startSSE(c)
	ctx := c.Request.Context()

	var drawn []models.Annotation
	steps := make(chan annotation.Step, annotateStepBuffer)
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
	}, func(step annotation.Step) {
		drawn = append(drawn, step.Annotations...)
		if step.Index == 0 {
			global.Logger.Info("annotate first step ready", "elapsedMs", time.Since(start).Milliseconds(), "marks", len(step.Annotations))
		}
		steps <- step
	})
	close(steps)
	<-spoken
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
		"level", annotation.Rung(drawn),
		"framesRejected", stats.FramesRejected,
		"framesRepaired", stats.FramesRepaired,
		"marksReceived", assembler.Report.Received,
		"dropped", assembler.Report.Dropped,
	)
	if global.Config.Annotate.SaveFixtures {
		saveFixture(question, image, mediaType, c.PostForm("context"))
	}
	emitSSE(c, "done", annotateDoneEvent{Steps: assembler.Steps()})
}

func (ac *AnnotateController) speakSteps(c *gin.Context, ctx context.Context, steps <-chan annotation.Step) {
	ttsFailureReported := false
	for step := range steps {
		event := annotateStepEvent{Step: step}
		if step.Text != "" {
			mime, b64, _, err := synthesizeAudio(ctx, ac.elevenLabs, step.Text)
			if err != nil {
				global.Logger.Warn("annotate: tts failed for step", "index", step.Index, "error", err.Error())
				if !ttsFailureReported {
					emitError(c, "tts", err)
					ttsFailureReported = true
				}
			}
			event.Mime, event.B64 = mime, b64
		}
		emitSSE(c, "step", event)
	}
}

type annotateStepEvent struct {
	annotation.Step
	Mime string `json:"mime,omitempty"`
	B64  string `json:"b64,omitempty"`
}

type annotateDoneEvent struct {
	Steps int `json:"steps"`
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
