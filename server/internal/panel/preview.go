package panel

import (
	"encoding/json"
	"regexp"

	"server-bui/internal/models"
)

var (
	kindField      = regexp.MustCompile(`"kind"\s*:\s*"([a-z]+)"`)
	openCitationAt = regexp.MustCompile(`\s?\[(s[\d,\s]*|https?:[^\]]*|h[tps:]*)?$`)
)

type previewRule struct {
	strings []string
	list    string
	entry   []string
	shape   func(map[string]any, Material) bool
}

var previewKinds = map[models.PanelPartKind]previewRule{
	models.PanelPartKindHeading:   {strings: []string{"text"}},
	models.PanelPartKindParagraph: {strings: []string{"text"}},
	models.PanelPartKindCallout:   {strings: []string{"tone", "text"}},
	models.PanelPartKindList:      {list: "items"},
	models.PanelPartKindPoints:    {list: "items", entry: []string{"label", "text"}},
	models.PanelPartKindSteps:     {list: "items", entry: []string{"name", "status"}},
	models.PanelPartKindItems:     {list: "items", entry: []string{"title"}, shape: previewItems},
	models.PanelPartKindTable:     {list: "rows", shape: previewTable},
}

func hasStrings(object map[string]any, keys []string) bool {
	for _, key := range keys {
		if _, ok := object[key].(string); !ok {
			return false
		}
	}
	return true
}

func completeEntries(entries []any, keys []string) []any {
	kept := entries[:0]
	for _, entry := range entries {
		object, isObject := entry.(map[string]any)
		if len(keys) == 0 || (isObject && hasStrings(object, keys)) {
			kept = append(kept, entry)
		}
	}
	return kept
}

func (rule previewRule) apply(part map[string]any, material Material) bool {
	if !hasStrings(part, rule.strings) {
		return false
	}
	if rule.list != "" {
		entries, _ := part[rule.list].([]any)
		entries = completeEntries(entries, rule.entry)
		if len(entries) == 0 {
			return false
		}
		part[rule.list] = entries
	}
	return rule.shape == nil || rule.shape(part, material)
}

func previewTable(part map[string]any, _ Material) bool {
	_, fromPage := part["from"]
	columns, _ := part["columns"].([]any)
	return !fromPage && len(columns) > 0
}

func spreadPreviewFacts(labels []any, item map[string]any) {
	values, _ := item["values"].([]any)
	var facts []map[string]any
	for i, value := range values {
		text, _ := value.(string)
		if i < len(labels) && text != "" {
			facts = append(facts, map[string]any{"label": labels[i], "value": text})
		}
	}
	delete(item, "values")
	if len(facts) > 0 {
		item["facts"] = facts
	}
}

func resolvePreviewImage(item map[string]any, material Material) {
	id, _ := item["image"].(string)
	delete(item, "image")
	delete(item, "url")
	if image, found := material.Image(id); found {
		item["image"] = image.Src
		if image.Link != "" {
			item["url"] = image.Link
		}
	}
}

func previewItems(part map[string]any, material Material) bool {
	labels, _ := part["facts"].([]any)
	items, _ := part["items"].([]any)
	for _, entry := range items {
		item, ok := entry.(map[string]any)
		if !ok {
			continue
		}
		resolvePreviewImage(item, material)
		spreadPreviewFacts(labels, item)
	}
	delete(part, "facts")
	return true
}

func PendingKind(pending string) (models.PanelPartKind, bool) {
	match := kindField.FindStringSubmatch(pending)
	if match == nil {
		return "", false
	}
	return models.PanelPartKind(match[1]), true
}

func Preview(pending string, material Material) (json.RawMessage, bool) {
	kind, ok := PendingKind(pending)
	rule, previewable := previewKinds[kind]
	if !ok || !previewable {
		return nil, false
	}
	closed, ok := CloseJSON(openCitationAt.ReplaceAllString(withoutCiteTags(pending), ""))
	if !ok {
		return nil, false
	}
	var part map[string]any
	if err := json.Unmarshal([]byte(closed), &part); err != nil || !rule.apply(part, material) {
		return nil, false
	}
	encoded, err := json.Marshal(part)
	if err != nil {
		return nil, false
	}
	return plainDashes(encoded), true
}
