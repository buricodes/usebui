package act

import (
	"context"
	"encoding/json"
	"strings"
	"time"

	"server-bui/global"
	"server-bui/internal/models"
	"server-bui/internal/prompt"
	"server-bui/pkg/utils"
)

type Helpers interface {
	StartHelper(ctx context.Context, userID int64, req models.AgentStartRequest) (string, error)
	TellHelper(ctx context.Context, userID int64, id, text string) error
	StopHelper(ctx context.Context, userID int64, id string) error
	Helpers(userID int64) []prompt.HelperBrief
}

const (
	helperTimeout   = 10 * time.Second
	helperLabelMax  = 60
	notStartedLabel = "not started: "
)

type helperActions struct {
	helpers Helpers
	userID  int64
	page    string
}

type helperLine struct {
	Task   string            `json:"task"`
	Label  string            `json:"label"`
	Depth  models.AgentDepth `json:"depth"`
	Helper string            `json:"helper"`
	Text   string            `json:"text"`
}

func (h helperActions) step(object fields) (models.ActStep, bool) {
	if raw, ok := object["helper"]; ok {
		return h.start(raw), true
	}
	if raw, ok := object["tell"]; ok {
		return h.tell(raw), true
	}
	if raw, ok := object["stop"]; ok {
		return h.stop(raw), true
	}
	return models.ActStep{}, false
}

func (h helperActions) start(raw json.RawMessage) models.ActStep {
	var line helperLine
	_ = json.Unmarshal(raw, &line)
	label := clipLabel(line.Label, line.Task)
	step := models.ActStep{Kind: models.ActKindHelper, Text: label}
	if h.helpers == nil || strings.TrimSpace(line.Task) == "" {
		step.Text = notStartedLabel + label
		return step
	}
	ctx, cancel := context.WithTimeout(context.Background(), helperTimeout)
	defer cancel()
	id, err := h.helpers.StartHelper(ctx, h.userID, models.AgentStartRequest{Task: line.Task, Label: label, Page: h.page, Depth: line.Depth})
	if err != nil {
		global.Logger.Warn("act helper not started", "error", err.Error())
		step.Text = notStartedLabel + err.Error()
		return step
	}
	step.Value = id
	return step
}

func (h helperActions) tell(raw json.RawMessage) models.ActStep {
	var line helperLine
	_ = json.Unmarshal(raw, &line)
	step := models.ActStep{Kind: models.ActKindTell, Text: line.Text}
	if h.helpers == nil || line.Helper == "" || strings.TrimSpace(line.Text) == "" {
		return step
	}
	ctx, cancel := context.WithTimeout(context.Background(), helperTimeout)
	defer cancel()
	if err := h.helpers.TellHelper(ctx, h.userID, line.Helper, line.Text); err != nil {
		global.Logger.Warn("act tell failed", "helper", line.Helper, "error", err.Error())
		return step
	}
	step.Value = line.Helper
	return step
}

func (h helperActions) stop(raw json.RawMessage) models.ActStep {
	var line helperLine
	_ = json.Unmarshal(raw, &line)
	step := models.ActStep{Kind: models.ActKindStopHelper, Text: line.Helper}
	if h.helpers == nil || line.Helper == "" {
		return step
	}
	ctx, cancel := context.WithTimeout(context.Background(), helperTimeout)
	defer cancel()
	if err := h.helpers.StopHelper(ctx, h.userID, line.Helper); err != nil {
		global.Logger.Warn("act stop failed", "helper", line.Helper, "error", err.Error())
		return step
	}
	step.Value = line.Helper
	return step
}

func (h helperActions) briefs(req models.ActRequest) []prompt.HelperBrief {
	if h.helpers == nil {
		return nil
	}
	return h.helpers.Helpers(h.userID)
}

func clipLabel(label, task string) string {
	text := strings.TrimSpace(label)
	if text == "" {
		text = strings.TrimSpace(task)
	}
	return utils.Truncate(text, helperLabelMax)
}
