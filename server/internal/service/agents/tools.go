package agents

import (
	"encoding/json"
	"strconv"
	"strings"

	"server-bui/internal/models"
	"server-bui/internal/panel"
	"server-bui/internal/service/anthropic"
	"server-bui/pkg/utils"
)

const (
	toolUpdatePlan = "update_plan"
	toolAskUser    = "ask_user"
	toolBrowser    = "browser"
	toolResearch   = "research"
	maxPlanSteps   = 12
	maxStepRunes   = 120
	maxChoices     = 4
	maxAskRunes    = 400
)

var browserStep = map[string]any{
	"type": "object",
	"properties": map[string]any{
		"op":        map[string]any{"type": "string", "enum": []string{"click", "fill", "press", "type", "paste", "scroll", "back", "wait_for"}},
		"ref":       map[string]any{"type": "string"},
		"text":      map[string]any{"type": "string"},
		"html":      map[string]any{"type": "string"},
		"key":       map[string]any{"type": "string"},
		"direction": map[string]any{"type": "string", "enum": []string{"up", "down"}},
		"gone":      map[string]any{"type": "boolean"},
	},
	"required": []string{"op"},
}

var clientTools = []map[string]any{
	{
		"name": toolBrowser,
		"description": "Work in websites through the user's Chrome, in your own tabs (in a window behind theirs). " +
			"open {url} opens a new tab of yours, open {tabId, url} moves one of yours; tabs lists the user's open tabs; snapshot {tabId} returns the page map with refs (#12); " +
			"click {tabId, ref}, fill {tabId, ref, text} (replaces the field's text; a select takes the option's visible text), press {tabId, key, ref?} (\"Enter\", \"Meta+A\"), type {tabId, text, ref?} (types into ref, or where the focus is, like a person; a tab and a new line press Tab and Enter; the result names the field it typed into), paste {tabId, html, ref?} (pastes formatted HTML where the focus is, or into ref, like a person pasting: headings, lists, bold, links and tables keep their formatting; in Google Docs it lands at the cursor), scroll {tabId, direction or ref}, back {tabId}; " +
			"batch {tabId, steps} runs up to 20 of those steps in order and stops at the first failure; wait_for {tabId, text, gone?} waits up to 10 s for text to appear or go; " +
			"screenshot {tabId} returns a picture of the tab; keep {tabId, why} keeps a tab open after the job (why: result or waiting); close {tabId} closes one of yours. " +
			"Every action returns what changed and the settled page map. Refs stay valid until the page navigates.",
		"input_schema": map[string]any{
			"type":     "object",
			"required": []string{"op"},
			"properties": map[string]any{
				"op":        map[string]any{"type": "string", "enum": []string{"open", "tabs", "snapshot", "click", "fill", "press", "type", "paste", "scroll", "back", "batch", "wait_for", "screenshot", "keep", "close"}},
				"tabId":     map[string]any{"type": "integer"},
				"url":       map[string]any{"type": "string"},
				"ref":       map[string]any{"type": "string"},
				"text":      map[string]any{"type": "string"},
				"html":      map[string]any{"type": "string"},
				"key":       map[string]any{"type": "string"},
				"direction": map[string]any{"type": "string", "enum": []string{"up", "down"}},
				"gone":      map[string]any{"type": "boolean"},
				"why":       map[string]any{"type": "string", "enum": []string{"result", "waiting"}},
				"steps":     map[string]any{"type": "array", "items": browserStep, "maxItems": 20},
			},
		},
	},
	{
		"name":        toolUpdatePlan,
		"description": "Updates the plan the user watches as this job's progress. Give the whole plan each time: 3 to 5 steps of a few words, each starting with an -ing word that says what you are doing (\"Creating the Google Sheet\"), each with its status (exactly one in_progress while you work).",
		"input_schema": map[string]any{
			"type":     "object",
			"required": []string{"plan"},
			"properties": map[string]any{
				"plan": map[string]any{
					"type": "array",
					"items": map[string]any{
						"type":     "object",
						"required": []string{"step", "status"},
						"properties": map[string]any{
							"step":   map[string]any{"type": "string"},
							"status": map[string]any{"type": "string", "enum": []string{"pending", "in_progress", "completed"}},
						},
					},
				},
			},
		},
	},
	{
		"name":        toolAskUser,
		"description": "Ask the user one short question and wait for the answer. Only for a fact only they know (which of two readings, their budget, dates or place); never to ask permission for what they already asked.",
		"input_schema": map[string]any{
			"type":     "object",
			"required": []string{"question"},
			"properties": map[string]any{
				"question": map[string]any{"type": "string"},
				"choices":  map[string]any{"type": "array", "items": map[string]any{"type": "string"}, "description": "Optional: two to four short answers"},
			},
		},
	},
}

func researchTool(most int) map[string]any {
	return map[string]any{
		"name": toolResearch,
		"description": "Send up to " + strconv.Itoa(most) + " research questions out at once. Each goes to its own researcher, who searches the web, reads the best pages in full and reports findings with a source link for each fact. " +
			"Use it for the parts of a big report: one clear question each, with what to find (figures, dates, comparisons). All findings come back together in one result.",
		"input_schema": map[string]any{
			"type":     "object",
			"required": []string{"questions"},
			"properties": map[string]any{
				"questions": map[string]any{
					"type":     "array",
					"maxItems": most,
					"items": map[string]any{
						"type":     "object",
						"required": []string{"question"},
						"properties": map[string]any{
							"question": map[string]any{"type": "string"},
							"focus":    map[string]any{"type": "string", "description": "What to find: figures, dates, comparisons, sources"},
						},
					},
				},
			},
		},
	}
}

func buildTools(limits panel.WebLimits, researchers int) ([]json.RawMessage, []string) {
	tools, betas := panel.WebTools(limits)
	client := clientTools
	if researchers > 0 {
		client = append(append([]map[string]any(nil), clientTools...), researchTool(researchers))
	}
	for i, tool := range client {
		if i == len(client)-1 {
			tool = withCache(tool)
		}
		encoded, err := json.Marshal(tool)
		if err != nil {
			panic(err)
		}
		tools = append(tools, encoded)
	}
	return tools, betas
}

func withCache(tool map[string]any) map[string]any {
	cached := make(map[string]any, len(tool)+1)
	for key, value := range tool {
		cached[key] = value
	}
	cached["cache_control"] = anthropic.Ephemeral
	return cached
}

type toolUse struct {
	ID    string          `json:"id"`
	Name  string          `json:"name"`
	Input json.RawMessage `json:"input"`
}

func toolUses(blocks []anthropic.ContentBlock) []toolUse {
	var uses []toolUse
	for _, block := range blocks {
		if block.Type != "tool_use" {
			continue
		}
		var use toolUse
		if json.Unmarshal(block.Raw, &use) == nil {
			uses = append(uses, use)
		}
	}
	return uses
}

func leadingText(blocks []anthropic.ContentBlock) string {
	var parts []string
	for _, block := range blocks {
		if block.Type != "text" {
			continue
		}
		var text struct {
			Text string `json:"text"`
		}
		if json.Unmarshal(block.Raw, &text) == nil && strings.TrimSpace(text.Text) != "" {
			parts = append(parts, strings.TrimSpace(text.Text))
		}
	}
	return strings.Join(parts, " ")
}

func parsePlan(input json.RawMessage) []models.AgentPlanStep {
	var args struct {
		Plan []models.AgentPlanStep `json:"plan"`
	}
	if json.Unmarshal(input, &args) != nil {
		return nil
	}
	plan := make([]models.AgentPlanStep, 0, min(len(args.Plan), maxPlanSteps))
	for _, step := range args.Plan {
		text := utils.Truncate(strings.TrimSpace(step.Step), maxStepRunes)
		if text == "" || len(plan) == maxPlanSteps {
			continue
		}
		plan = append(plan, models.AgentPlanStep{Step: text, Status: knownStatus(step.Status)})
	}
	return plan
}

func knownStatus(status models.AgentStepStatus) models.AgentStepStatus {
	switch status {
	case models.AgentStepStatusInProgress, models.AgentStepStatusCompleted:
		return status
	}
	return models.AgentStepStatusPending
}

func parseQuestion(use toolUse) *storedQuestion {
	var args struct {
		Question string   `json:"question"`
		Choices  []string `json:"choices"`
	}
	_ = json.Unmarshal(use.Input, &args)
	question := &storedQuestion{Text: utils.Truncate(strings.TrimSpace(args.Question), maxAskRunes), ToolUseID: use.ID}
	for _, choice := range args.Choices {
		if choice = strings.TrimSpace(choice); choice != "" && len(question.Choices) < maxChoices {
			question.Choices = append(question.Choices, utils.Truncate(choice, maxStepRunes))
		}
	}
	return question
}
