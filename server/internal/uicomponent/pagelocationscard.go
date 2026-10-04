package uicomponent

import (
	"encoding/json"
	"fmt"
)

type ShowMeOnPageTarget struct {
	Step  string `json:"step"`
	Name  string `json:"name"`
	Where string `json:"where"`
	Tint  string `json:"tint"`
}

type PageLocationsCardData struct {
	Title        string               `json:"title"`
	Note         string               `json:"note"`
	Targets      []ShowMeOnPageTarget `json:"targets"`
	QuickActions []string             `json:"quickActions"`
}

func validatePageLocationsCard(data json.RawMessage) (json.RawMessage, error) {
	var d PageLocationsCardData
	raw, err := decodeStrict(data, &d)
	if err != nil {
		return nil, err
	}

	if err := requireNonEmptyString("title", d.Title); err != nil {
		return nil, err
	}
	if err := requireNonEmptyString("note", d.Note); err != nil {
		return nil, err
	}

	if err := requireSlicePresent(raw, "targets", "targets", d.Targets); err != nil {
		return nil, err
	}
	for i, t := range d.Targets {
		if err := requireNonEmptyString(fmt.Sprintf("targets[%d].step", i), t.Step); err != nil {
			return nil, err
		}
		if err := requireNonEmptyString(fmt.Sprintf("targets[%d].name", i), t.Name); err != nil {
			return nil, err
		}
		if err := requireNonEmptyString(fmt.Sprintf("targets[%d].where", i), t.Where); err != nil {
			return nil, err
		}
		if err := requireNonEmptyString(fmt.Sprintf("targets[%d].tint", i), t.Tint); err != nil {
			return nil, err
		}
	}

	if err := requireSlicePresent(raw, "quickActions", "quickActions", d.QuickActions); err != nil {
		return nil, err
	}
	for i, q := range d.QuickActions {
		if err := requireNonEmptyString(fmt.Sprintf("quickActions[%d]", i), q); err != nil {
			return nil, err
		}
	}

	return data, nil
}
