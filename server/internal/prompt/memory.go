package prompt

import (
	"encoding/json"
	"fmt"
	"strings"

	"server-bui/internal/models"
)

const MemoryWriterPromptVersion = "v2"

var MemoryWriterInstruction = text("memory_writer.md")

var MemoryWriterSchema = json.RawMessage(`{
  "type": "object",
  "additionalProperties": false,
  "properties": {
    "memories": {
      "type": "array",
      "items": {
        "type": "object",
        "additionalProperties": false,
        "properties": {
          "kind": { "type": "string", "enum": ["about_me", "preference", "contact", "item", "snippet", "link", "note"] },
          "personal": { "type": "boolean" },
          "title": { "type": "string" },
          "content": { "type": "string" },
          "data": {
            "type": "array",
            "items": {
              "type": "object",
              "additionalProperties": false,
              "properties": { "name": { "type": "string" }, "value": { "type": "string" } },
              "required": ["name", "value"]
            }
          },
          "keywords": { "type": "array", "items": { "type": "string" } }
        },
        "required": ["kind", "personal", "title", "content", "data", "keywords"]
      }
    }
  },
  "required": ["memories"]
}`)

type MemoryWriterInput struct {
	Goal      string
	UserWords string
	Page      models.MemorySource
	Selection string
	Pointed   []string
	Existing  []models.Memory
}

func ComposeMemoryWriterMessage(in MemoryWriterInput) string {
	parts := []string{"Goal: " + in.Goal, "The user said: " + in.UserWords}
	if in.Page.Title != "" || in.Page.URL != "" {
		parts = append(parts, fmt.Sprintf("Page: %q (%s)", in.Page.Title, in.Page.URL))
	}
	if in.Selection != "" {
		parts = append(parts, "Selected text:\n"+in.Selection)
	}
	if len(in.Pointed) > 0 {
		parts = append(parts, "What the user pointed at:\n"+strings.Join(in.Pointed, "\n"))
	}
	if len(in.Existing) > 0 {
		titles := make([]string, len(in.Existing))
		for i, memory := range in.Existing {
			titles[i] = fmt.Sprintf("- %s: %q", memory.Kind, memory.Title)
		}
		parts = append(parts, "Existing memories:\n"+strings.Join(titles, "\n"))
	}
	return strings.Join(parts, "\n\n")
}

const memoryContentShown = 500

func FormatMemories(memories []models.Memory) string {
	lines := []string{"What the user asked you to remember (see §12):"}
	for i, memory := range memories {
		label := string(memory.Kind)
		if memory.Personal {
			label += ", personal"
		}
		content := []rune(memory.Content)
		if len(content) > memoryContentShown {
			content = append(content[:memoryContentShown], '…')
		}
		line := fmt.Sprintf("M%d (%s) %s: %s", i+1, label, memory.Title, string(content))
		for name, value := range memory.Data {
			line += fmt.Sprintf("; %s: %s", name, value)
		}
		lines = append(lines, line)
	}
	return strings.Join(lines, "\n")
}
