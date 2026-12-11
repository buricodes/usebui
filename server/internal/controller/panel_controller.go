package controller

import (
	"encoding/json"
	"net/http"
	"os"
	"path/filepath"
	"strings"
	"time"

	"github.com/gin-gonic/gin"

	"server-bui/global"
	"server-bui/internal/models"
	"server-bui/internal/prompt"
	"server-bui/internal/service/anthropic"
	"server-bui/internal/service/panel"
	"server-bui/pkg/analytics"
	"server-bui/pkg/response"
)

type PanelController struct {
	panels *panel.Service
}

func NewPanelController(panels *panel.Service) *PanelController {
	return &PanelController{panels: panels}
}

func (pc *PanelController) Panel(c *gin.Context) {
	start := time.Now()
	var payload models.PanelPayload
	if err := c.ShouldBindJSON(&payload); err != nil || strings.TrimSpace(payload.Goal) == "" {
		response.Fail(c, http.StatusBadRequest, "payload must be PanelPayload JSON with a goal")
		return
	}
	if global.Config.Panel.SaveFixtures {
		savePanelFixture(payload)
	}

	startSSE(c)
	ctx, meter := anthropic.WithMeter(c.Request.Context())
	stats, err := pc.panels.Build(ctx, payload, panel.Sink{
		Activity: func(text string) {
			emitSSE(c, models.PanelEventNameActivity, models.PanelActivityEvent{Text: text})
		},
		Web: func(pages []models.PanelCitation) {
			emitSSE(c, models.PanelEventNameWeb, models.PanelWebEvent{Pages: pages})
		},
		Read: func(pages []models.PanelCitation) {
			emitSSE(c, models.PanelEventNameRead, models.PanelReadEvent{Pages: pages})
		},
		Start: func(index int, kind models.PanelPartKind) {
			emitSSE(c, models.PanelEventNameStart, models.PanelStartEvent{Index: index, Kind: kind})
		},
		Delta: func(index int, part json.RawMessage, citations []models.PanelCitation) {
			emitSSE(c, models.PanelEventNameDelta, models.PanelPartEvent{Index: index, Part: part, Citations: citations})
		},
		Part: func(index int, part json.RawMessage, citations []models.PanelCitation) {
			emitSSE(c, models.PanelEventNamePart, models.PanelPartEvent{Index: index, Part: part, Citations: citations})
		},
	})
	global.Logger.Info("panel done",
		"elapsedMs", time.Since(start).Milliseconds(),
		"firstTokenMs", stats.FirstTokenMs,
		"firstPartMs", stats.FirstPartMs,
		"parts", stats.Parts,
		"inputTokens", stats.InputTokens,
		"outputTokens", stats.OutputTokens,
		"webSearches", stats.Searches,
		"webFetches", stats.Fetches,
		"dropped", stats.Dropped,
		"kinds", strings.Join(stats.Kinds, ","),
		"promptVersion", prompt.PanelPromptVersion,
		"sections", len(payload.Page.Sections),
		"tables", len(payload.Page.Tables),
		"images", len(payload.Page.Images),
		"links", len(payload.Page.Links),
		global.UserText("goal", payload.Goal),
	)
	analytics.Capture(c.Request.Context(), "panel_made", analytics.Props{
		"ok":            err == nil,
		"ms":            time.Since(start).Milliseconds(),
		"first_part_ms": stats.FirstPartMs,
		"parts":         stats.Parts,
		"kinds":         stats.Kinds,
		"web_searches":  stats.Searches,
		"web_fetches":   stats.Fetches,
		"input_tokens":  stats.InputTokens,
		"output_tokens": stats.OutputTokens,
		"cost_usd":      meter.USD(),
	})
	if err != nil {
		emitError(c, models.ErrorStageLLM, err)
		return
	}
	if stats.ReadRequested {
		return
	}
	emitSSE(c, models.PanelEventNameDone, models.PanelDoneEvent{Parts: stats.Parts, Dropped: stats.Dropped})
}

func savePanelFixture(payload models.PanelPayload) {
	dir := filepath.Join(global.Config.Logging.Dir, "panel-fixtures", time.Now().Format("20060102-150405.000"))
	encoded, err := json.MarshalIndent(payload, "", "  ")
	if err == nil {
		err = os.MkdirAll(dir, 0o755)
	}
	if err == nil {
		err = os.WriteFile(filepath.Join(dir, "payload.json"), encoded, 0o644)
	}
	if err != nil {
		global.Logger.Warn("panel: saving fixture", "error", err.Error())
	}
}
