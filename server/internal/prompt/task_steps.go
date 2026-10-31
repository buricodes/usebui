package prompt

import (
	"encoding/json"
	"fmt"
	"strings"
)

const TaskStepsPromptVersion = "v3"

var TaskStepsSystemInstruction = text("task_steps.md")

var TaskStepsSchema = json.RawMessage(`{
  "type": "object",
  "additionalProperties": false,
  "properties": {
    "results": { "type": "integer" },
    "steps": { "type": "array", "items": { "type": "string" } }
  },
  "required": ["results", "steps"]
}`)

type TaskStepsInput struct {
	Goal      string
	UserWords string
	Values    map[string]string
}

func ComposeTaskStepsMessage(in TaskStepsInput) string {
	lines := []string{fmt.Sprintf("Goal: %s", in.Goal)}
	if in.UserWords != "" {
		lines = append(lines, fmt.Sprintf("The user's own words: %q", in.UserWords))
	}
	lines = append(lines, valueLines(in.Values)...)
	return strings.Join(lines, "\n")
}
