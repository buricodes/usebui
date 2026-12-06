package panel

import (
	"encoding/json"
	"fmt"

	"server-bui/internal/models"
)

type checker func(json.RawMessage, Material) (any, error)

var checkers = map[models.PanelPartKind]checker{
	models.PanelPartKindHeading:     checkHeading,
	models.PanelPartKindParagraph:   checkParagraph,
	models.PanelPartKindList:        checkList,
	models.PanelPartKindPoints:      checkPoints,
	models.PanelPartKindItems:       checkItems,
	models.PanelPartKindGallery:     checkGallery,
	models.PanelPartKindTable:       checkTable,
	models.PanelPartKindChart:       checkChart,
	models.PanelPartKindMetric:      checkMetric,
	models.PanelPartKindSteps:       checkSteps,
	models.PanelPartKindCallout:     checkCallout,
	models.PanelPartKindChoices:     checkChoices,
	models.PanelPartKindSuggestions: checkSuggestions,
}

func Check(line string, material Material) (json.RawMessage, models.PanelPartKind, error) {
	line = withoutCiteTags(line)
	var probe struct {
		Kind models.PanelPartKind `json:"kind"`
	}
	if err := json.Unmarshal([]byte(line), &probe); err != nil {
		return nil, "", fmt.Errorf("not a json object: %w", err)
	}
	check, ok := checkers[probe.Kind]
	if !ok {
		return nil, probe.Kind, fmt.Errorf("unknown kind %q", probe.Kind)
	}
	part, err := check(json.RawMessage(line), material)
	if err != nil {
		return nil, probe.Kind, fmt.Errorf("%s: %w", probe.Kind, err)
	}
	normalized, err := json.Marshal(part)
	if err != nil {
		return nil, probe.Kind, fmt.Errorf("%s: re-encoding: %w", probe.Kind, err)
	}
	return plainDashes(normalized), probe.Kind, nil
}
