package panel

import (
	"encoding/json"
	"strings"

	"server-bui/internal/models"
)

const maxReadPages = 3

func IsPartKind(kind models.PanelPartKind) bool {
	_, ok := checkers[kind]
	return ok
}

func (s Sources) Lookup(id string) (models.PanelCitation, bool) {
	citation, ok := s.byID[id]
	return citation, ok
}

func (s Sources) IDFor(address string) (string, bool) {
	id, ok := s.byURL[addressKey(address)]
	return id, ok
}

const ReadToolName = "read_linked_pages"

var readTool = mustJSON(map[string]any{
	"name": ReadToolName,
	"description": "Open up to three pages that this page links to, in the user's own browser where they are signed in, and get their text. " +
		"Use it when the goal needs the details behind links listed on this page (products, tickets, orders, articles) and the material only shows the links. " +
		"Give the link ids from the sources list, such as s4, most promising first.",
	"input_schema": map[string]any{
		"type":       "object",
		"properties": map[string]any{"sources": map[string]any{"type": "array", "items": map[string]any{"type": "string"}, "maxItems": maxReadPages}},
		"required":   []string{"sources"},
	},
})

func ReadTool() json.RawMessage {
	return readTool
}

func ReadRequest(blockType string, start json.RawMessage, input string, sources Sources) ([]models.PanelCitation, bool) {
	var head struct {
		Name string `json:"name"`
	}
	var request struct {
		Sources []string `json:"sources"`
	}
	if blockType != "tool_use" || json.Unmarshal(start, &head) != nil || head.Name != ReadToolName {
		return nil, false
	}
	if json.Unmarshal([]byte(input), &request) != nil {
		return nil, false
	}
	var pages []models.PanelCitation
	for _, id := range request.Sources {
		page, found := sources.Lookup(strings.TrimSpace(id))
		if found && page.ID != SourceID(0) && len(pages) < maxReadPages {
			pages = append(pages, page)
		}
	}
	return pages, len(pages) > 0
}
