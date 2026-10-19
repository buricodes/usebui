package prompt

import (
	"encoding/json"
	"fmt"
	"strings"

	"server-bui/internal/models"
)

const FillPlanPromptVersion = "v5"

var FillPlanSystemInstruction = text("fill_plan.md")

var FillPlanSchema = json.RawMessage(`{
  "type": "object",
  "additionalProperties": false,
  "properties": {
    "fills": {
      "type": "array",
      "items": {
        "type": "object",
        "additionalProperties": false,
        "properties": { "ref": { "type": "string" }, "value": { "type": "string" } },
        "required": ["ref", "value"]
      }
    }
  },
  "required": ["fills"]
}`)

type FillPlanInput struct {
	Goal       string
	UserWords  string
	Values     map[string]string
	Fields     []models.FillPlanField
	FormValues []models.FormValue
	Progress   []string
}

func ComposeFillPlanMessage(in FillPlanInput) string {
	lines := []string{fmt.Sprintf("Goal: %s", in.Goal)}
	if in.UserWords != "" {
		lines = append(lines, fmt.Sprintf("The user's own words: %q", in.UserWords))
	}
	lines = append(lines, valueLines(in.Values)...)
	lines = append(lines, progressLines(in.Progress)...)
	lines = append(lines, formValueLines(in.FormValues)...)
	lines = append(lines, "Empty fields of the form:")
	for _, field := range in.Fields {
		lines = append(lines, describeFillPlanField(field))
	}
	return strings.Join(lines, "\n")
}

func describeFillPlanField(field models.FillPlanField) string {
	parts := []string{fmt.Sprintf("- %s: label %q", field.Ref, field.Label)}
	if field.Kind != "" {
		parts = append(parts, "kind "+field.Kind)
	}
	if field.Placeholder != "" {
		parts = append(parts, fmt.Sprintf("placeholder %q", field.Placeholder))
	}
	if field.Required {
		parts = append(parts, "required")
	}
	if len(field.Options) > 0 {
		parts = append(parts, "options "+quotedList(field.Options))
	}
	return strings.Join(parts, ", ")
}
