package controller

import (
	"crypto/rand"
	"encoding/hex"
	"strconv"
	"time"

	"github.com/gin-gonic/gin"

	"server-bui/global"
	"server-bui/internal/models"
	"server-bui/internal/uicomponent"
	"server-bui/pkg/utils"
)

type pendingBlockReveal struct {
	id            string
	afterSentence int
	revealed      bool
}

func (tc *TurnController) emitBlocks(c *gin.Context, blocks []models.UIBlockInstruction) (emitted int, reveals []pendingBlockReveal) {
	for _, b := range blocks {
		id := newBlockID()
		if tc.emitUIBlock(c, id, b) {
			emitted++
			reveals = append(reveals, pendingBlockReveal{id: id, afterSentence: b.AfterSentence})
		}
	}
	return emitted, reveals
}

func (tc *TurnController) emitUIBlock(c *gin.Context, id string, b models.UIBlockInstruction) bool {
	switch b.Kind {
	case "component":
		spec, ok := uicomponent.Lookup(b.Component)
		if !ok {
			global.Logger.Warn("model named an unregistered ui block component, dropping", "blockId", id, "component", b.Component)
			return false
		}
		if b.Caption == "" {
			global.Logger.Warn("component ui block missing caption, dropping", "blockId", id, "component", b.Component)
			return false
		}

		normalized, err := spec.Validate(b.Data)
		if err != nil {
			global.Logger.Warn("model's ui block data failed validation, dropping", "blockId", id, "component", b.Component, "error", err.Error(), "dataPreview", utils.Truncate(string(b.Data), 500))
			return false
		}

		global.Logger.Info("ui block validated and emitted", "blockId", id, "kind", "component", "component", b.Component)
		tc.emit(c, "ui.block", models.UIBlockEvent{ID: id, Kind: "component", Component: b.Component, Data: normalized, Caption: b.Caption})
		return true

	case "text":
		if b.Text == "" {
			global.Logger.Warn("text ui block has empty text, dropping", "blockId", id)
			return false
		}

		global.Logger.Info("ui block validated and emitted", "blockId", id, "kind", "text")
		tc.emit(c, "ui.block", models.UIBlockEvent{ID: id, Kind: "text", Text: b.Text})
		return true

	default:
		global.Logger.Warn("model produced an unrecognized ui block kind, dropping", "blockId", id, "kind", b.Kind)
		return false
	}
}

func appendUIDropNotice(summary string) string {
	notice := "At least one visual intended for this turn failed validation and was not actually shown to the user."
	if summary == "" {
		return notice
	}
	return summary + " " + notice
}

func newBlockID() string {
	buf := make([]byte, 8)
	if _, err := rand.Read(buf); err != nil {
		return strconv.FormatInt(time.Now().UnixNano(), 36)
	}
	return hex.EncodeToString(buf)
}
