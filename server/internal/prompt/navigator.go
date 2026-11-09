package prompt

import (
	"encoding/json"
	"fmt"
	"strings"

	"server-bui/internal/models"
)

const NavigatorPromptVersion = "v5"

var NavigatorSystemInstruction = text("navigator.md")

var NavigatorSchema = json.RawMessage(`{
  "type": "object",
  "additionalProperties": false,
  "properties": {
    "lastStep": { "type": "string" },
    "memory": { "type": "string" },
    "plan": { "type": "array", "items": { "type": "string" } },
    "recipeUsed": { "type": "string" },
    "recipe": {
      "type": "object",
      "additionalProperties": false,
      "properties": {
        "task": { "type": "string" },
        "steps": { "type": "array", "items": { "type": "string" } }
      },
      "required": ["task", "steps"]
    },
    "next": {
      "type": "object",
      "additionalProperties": false,
      "properties": {
        "action": { "type": "string", "enum": ["click", "fill", "press", "check", "uncheck", "scroll", "back", "done", "cannot", "elsewhere"] },
        "target": { "type": "string" },
        "key": { "type": "string", "enum": ["", "Enter", "Escape", "Tab", "ArrowDown", "ArrowUp", "ArrowLeft", "ArrowRight"] },
        "reason": { "type": "string" }
      },
      "required": ["action", "target", "key", "reason"]
    }
  },
  "required": ["lastStep", "memory", "plan", "recipeUsed", "recipe", "next"]
}`)

type NavigatorInput struct {
	State     string
	History   []string
	Plan      []string
	Memory    string
	NeedsLook string
	Selected  []string
	OnTop     []string
	Recipes   []models.SiteRecipe
	Later     []string
}

func ComposeNavigatorMessage(in NavigatorInput) string {
	sections := []string{in.State}
	if len(in.History) > 0 {
		sections = append(sections, "Steps taken so far, oldest first:\n"+numbered(in.History))
	} else {
		sections = append(sections, "Steps taken so far: none, this is the first step.")
	}
	if len(in.Plan) > 0 {
		sections = append(sections, "Your plan from last time:\n"+numbered(in.Plan))
	}
	if len(in.OnTop) > 0 {
		sections = append(sections, "Open on top of the page right now (a popup, menu, list or picker), with these controls: "+strings.Join(in.OnTop, ", "))
	}
	if len(in.Selected) > 0 {
		sections = append(sections, "Items Bui has already ticked or selected for this task: "+strings.Join(in.Selected, ", "))
	}
	if in.Memory != "" {
		sections = append(sections, "Your notes from last time: "+in.Memory)
	}
	if len(in.Recipes) > 0 {
		sections = append(sections, "How tasks were done on this site before (hints; the page always wins):\n"+recipeLines(in.Recipes))
	}
	if len(in.Later) > 0 {
		sections = append(sections, "Bui split the user's request into jobs and does them one at a time. This run is only the job in Bui's reading above. These come after it, each as its own run, so leave them alone now:\n"+numbered(in.Later))
	}
	if in.NeedsLook != "" {
		sections = append(sections, "Bui's own checks flagged a problem: "+in.NeedsLook)
	}
	return strings.Join(sections, "\n\n")
}

func recipeLines(recipes []models.SiteRecipe) string {
	lines := make([]string, 0, len(recipes))
	for _, recipe := range recipes {
		lines = append(lines, fmt.Sprintf("- %s: %s", recipe.Task, strings.Join(recipe.Steps, " → ")))
	}
	return strings.Join(lines, "\n")
}

func numbered(lines []string) string {
	out := make([]string, len(lines))
	for i, line := range lines {
		out[i] = fmt.Sprintf("%d. %s", i+1, line)
	}
	return strings.Join(out, "\n")
}
