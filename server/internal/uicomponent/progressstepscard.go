package uicomponent

import (
	"encoding/json"
	"fmt"
)

type WorkingOnItStep struct {
	Name   string `json:"name"`
	Meta   string `json:"meta"`
	Status string `json:"status"`
}

type ProgressStepsCardData struct {
	Title string            `json:"title"`
	Steps []WorkingOnItStep `json:"steps"`
}

func validateProgressStepsCard(data json.RawMessage) (json.RawMessage, error) {
	var d ProgressStepsCardData
	raw, err := decodeStrict(data, &d)
	if err != nil {
		return nil, err
	}

	if err := requireNonEmptyString("title", d.Title); err != nil {
		return nil, err
	}

	if err := requireSlicePresent(raw, "steps", "steps", d.Steps); err != nil {
		return nil, err
	}
	for i, s := range d.Steps {
		if err := requireNonEmptyString(fmt.Sprintf("steps[%d].name", i), s.Name); err != nil {
			return nil, err
		}
		if err := requireNonEmptyString(fmt.Sprintf("steps[%d].meta", i), s.Meta); err != nil {
			return nil, err
		}
		if err := requireOneOf(fmt.Sprintf("steps[%d].status", i), s.Status, "done", "active", "pending"); err != nil {
			return nil, err
		}
	}

	return data, nil
}
