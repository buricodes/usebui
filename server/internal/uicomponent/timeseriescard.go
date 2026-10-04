package uicomponent

import (
	"encoding/json"
	"fmt"
)

type TimeSeriesCardData struct {
	Title      string    `json:"title"`
	Ranges     []string  `json:"ranges"`
	Bars       []float64 `json:"bars"`
	TimeLabels []string  `json:"timeLabels"`
}

func validateTimeSeriesCard(data json.RawMessage) (json.RawMessage, error) {
	var d TimeSeriesCardData
	raw, err := decodeStrict(data, &d)
	if err != nil {
		return nil, err
	}

	if err := requireNonEmptyString("title", d.Title); err != nil {
		return nil, err
	}

	if err := requireSlicePresent(raw, "ranges", "ranges", d.Ranges); err != nil {
		return nil, err
	}
	for i, r := range d.Ranges {
		if err := requireOneOf(fmt.Sprintf("ranges[%d]", i), r, "Day", "Week", "Month"); err != nil {
			return nil, err
		}
	}

	if err := requireSlicePresent(raw, "bars", "bars", d.Bars); err != nil {
		return nil, err
	}

	if err := requireSlicePresent(raw, "timeLabels", "timeLabels", d.TimeLabels); err != nil {
		return nil, err
	}
	for i, l := range d.TimeLabels {
		if err := requireNonEmptyString(fmt.Sprintf("timeLabels[%d]", i), l); err != nil {
			return nil, err
		}
	}

	return data, nil
}
