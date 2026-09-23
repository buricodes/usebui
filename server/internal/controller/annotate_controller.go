package controller

import (
	"io"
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
	"server-bui/internal/service/tts"
	"server-bui/pkg/response"
)

const maxAnnotateImageBytes = 8 << 20

type AnnotateController struct {
	annotateService *ai.AnnotateService
	ttsService      *tts.TTSService
}

func NewAnnotateController(annotateService *ai.AnnotateService, ttsService *tts.TTSService) *AnnotateController {
	return &AnnotateController{annotateService: annotateService, ttsService: ttsService}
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

	fileHeader, err := c.FormFile("image")
	if err != nil {
		response.Fail(c, http.StatusBadRequest, "missing image file")
		return
	}
	if fileHeader.Size > maxAnnotateImageBytes {
		response.Fail(c, http.StatusRequestEntityTooLarge, "image too large")
		return
	}
	mediaType := fileHeader.Header.Get("Content-Type")
	if mediaType != "image/jpeg" && mediaType != "image/png" && mediaType != "image/webp" {
		response.Fail(c, http.StatusBadRequest, "image must be jpeg, png or webp")
		return
	}
	file, err := fileHeader.Open()
	if err != nil {
		response.Fail(c, http.StatusBadRequest, "could not open image file")
		return
	}
	defer file.Close()
	image, err := io.ReadAll(file)
	if err != nil {
		response.Fail(c, http.StatusBadRequest, "could not read image file")
		return
	}

	startSSE(c)
	ctx := c.Request.Context()

	stepCh := make(chan []byte, 8)
	var content string
	var modelErr error
	go func() {
		defer close(stepCh)
		tracker := &annotation.StepTracker{}
		content, modelErr = ac.annotateService.Annotate(ctx, prompt.AnnotateSystemInstruction, prompt.ComposeAnnotatePrompt(question, width, height), image, mediaType, func(delta string) {
			for _, raw := range tracker.Feed(delta) {
				stepCh <- raw
			}
		})
	}()

	assembler := annotation.NewAssembler(width, height)
	var firstStepMs int64 = -1
	for raw := range stepCh {
		step, err := assembler.Step(raw)
		if err != nil {
			global.Logger.Warn("annotate: dropping malformed step", "error", err.Error(), "rawPreview", previewString(string(raw), 300))
			continue
		}
		event := annotateStepEvent{Step: step}
		if step.Text != "" {
			mime, b64, _, err := synthesizeAudio(ctx, ac.ttsService, "", step.Text)
			if err != nil {
				global.Logger.Warn("annotate: tts failed for step", "index", step.Index, "error", err.Error())
			}
			event.Mime, event.B64 = mime, b64
		}
		if firstStepMs < 0 {
			firstStepMs = time.Since(start).Milliseconds()
			global.Logger.Info("annotate first step ready", "elapsedMs", firstStepMs, "marks", len(step.Annotations))
		}
		emitSSE(c, "step", event)
	}

	if modelErr != nil && assembler.Steps() == 0 {
		global.Logger.Error("annotate failed at model stage", "elapsedMs", time.Since(start).Milliseconds(), "error", modelErr.Error())
		emitSSE(c, "error", models.ErrorEvent{Stage: "llm", Message: modelErr.Error()})
		return
	}
	if assembler.Steps() == 0 {
		global.Logger.Warn("annotate: model returned no steps", "contentPreview", previewString(content, 500))
		emitSSE(c, "error", models.ErrorEvent{Stage: "llm", Message: "model returned no steps"})
		return
	}

	global.Logger.Info("annotate done",
		"elapsedMs", time.Since(start).Milliseconds(),
		"firstStepMs", firstStepMs,
		"promptVersion", prompt.AnnotatePromptVersion,
		"model", ac.annotateService.Model(),
		"imageBytes", len(image),
		"imageWidth", width,
		"imageHeight", height,
		"steps", assembler.Steps(),
		"marksReceived", assembler.Report.Received,
		"dropped", assembler.Report.Dropped,
	)
	if os.Getenv("ANNOTATE_SAVE_FIXTURES") == "true" {
		saveFixture(question, image, mediaType)
	}
	emitSSE(c, "done", annotateDoneEvent{Steps: assembler.Steps()})
}

type annotateStepEvent struct {
	annotation.Step
	Mime string `json:"mime,omitempty"`
	B64  string `json:"b64,omitempty"`
}

type annotateDoneEvent struct {
	Steps int `json:"steps"`
}

func saveFixture(question string, image []byte, mediaType string) {
	dir := filepath.Join(global.Config.Logging.Dir, "annotate-fixtures", time.Now().Format("20060102-150405.000"))
	ext := ".jpg"
	if mediaType == "image/png" {
		ext = ".png"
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
}
