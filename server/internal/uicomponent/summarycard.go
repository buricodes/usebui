package uicomponent

import (
	"encoding/json"
	"fmt"
)

type SummaryCardPoint struct {
	Label       string `json:"label"`
	LabelColor  string `json:"labelColor"`
	Description string `json:"description"`
}

type SummaryCardData struct {
	Paragraphs       []string           `json:"paragraphs"`
	Points           []SummaryCardPoint `json:"points"`
	Note             string             `json:"note,omitempty"`
	SuggestedActions []string           `json:"suggestedActions,omitempty"`
}

func validateSummaryCard(data json.RawMessage) (json.RawMessage, error) {
	var d SummaryCardData
	raw, err := decodeStrict(data, &d)
	if err != nil {
		return nil, err
	}

	if err := requireSlicePresent(raw, "paragraphs", "paragraphs", d.Paragraphs); err != nil {
		return nil, err
	}
	for i, p := range d.Paragraphs {
		if err := requireNonEmptyString(fmt.Sprintf("paragraphs[%d]", i), p); err != nil {
			return nil, err
		}
	}

	if err := requireSlicePresent(raw, "points", "points", d.Points); err != nil {
		return nil, err
	}
	for i, p := range d.Points {
		if err := requireNonEmptyString(fmt.Sprintf("points[%d].label", i), p.Label); err != nil {
			return nil, err
		}
		if err := requireNonEmptyString(fmt.Sprintf("points[%d].labelColor", i), p.LabelColor); err != nil {
			return nil, err
		}
		if err := requireNonEmptyString(fmt.Sprintf("points[%d].description", i), p.Description); err != nil {
			return nil, err
		}
	}

	return data, nil
}
