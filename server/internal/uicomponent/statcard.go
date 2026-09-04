package uicomponent

import (
	"encoding/json"
	"fmt"
	"strconv"
)

type StatCardValue string

func (v *StatCardValue) UnmarshalJSON(b []byte) error {
	var s string
	if err := json.Unmarshal(b, &s); err == nil {
		*v = StatCardValue(s)
		return nil
	}
	var f float64
	if err := json.Unmarshal(b, &f); err != nil {
		return fmt.Errorf("must be a string or number, got %s", string(b))
	}
	*v = StatCardValue(strconv.FormatFloat(f, 'f', -1, 64))
	return nil
}

type StatCardBreakdownItem struct {
	Label string        `json:"label"`
	Value StatCardValue `json:"value"`
}

type StatCardStat struct {
	ID              string                  `json:"id"`
	Label           string                  `json:"label"`
	AccentColor     string                  `json:"accentColor"`
	Badge           string                  `json:"badge"`
	Value           StatCardValue           `json:"value"`
	Unit            string                  `json:"unit"`
	ProgressPercent float64                 `json:"progressPercent"`
	Caption         []string                `json:"caption"`
	Breakdown       []StatCardBreakdownItem `json:"breakdown"`
	BreakdownLayout string                  `json:"breakdownLayout"`
	Sparkline       []float64               `json:"sparkline,omitempty"`
	Note            string                  `json:"note,omitempty"`
}

type StatCardData struct {
	Stat StatCardStat `json:"stat"`
}

func validateStatCard(data json.RawMessage) (json.RawMessage, error) {
	var d StatCardData
	raw, err := decodeStrict(data, &d)
	if err != nil {
		return nil, err
	}
	if err := requirePresent(raw, "stat", "stat"); err != nil {
		return nil, err
	}
	var statRaw map[string]json.RawMessage
	if err := json.Unmarshal(raw["stat"], &statRaw); err != nil {
		return nil, fmt.Errorf("stat: %w", err)
	}

	s := d.Stat
	if err := requireAllNonEmptyStrings(
		fieldCheck{"stat.id", s.ID},
		fieldCheck{"stat.label", s.Label},
		fieldCheck{"stat.accentColor", s.AccentColor},
		fieldCheck{"stat.badge", s.Badge},
		fieldCheck{"stat.value", string(s.Value)},
		fieldCheck{"stat.unit", s.Unit},
	); err != nil {
		return nil, err
	}

	if err := requirePresent(statRaw, "progressPercent", "stat.progressPercent"); err != nil {
		return nil, err
	}

	if err := requireSlicePresent(statRaw, "caption", "stat.caption", s.Caption); err != nil {
		return nil, err
	}
	for i, c := range s.Caption {
		if err := requireNonEmptyString(fmt.Sprintf("stat.caption[%d]", i), c); err != nil {
			return nil, err
		}
	}

	if err := requireSlicePresent(statRaw, "breakdown", "stat.breakdown", s.Breakdown); err != nil {
		return nil, err
	}
	for i, b := range s.Breakdown {
		if err := requireNonEmptyString(fmt.Sprintf("stat.breakdown[%d].label", i), b.Label); err != nil {
			return nil, err
		}
		if err := requireNonEmptyString(fmt.Sprintf("stat.breakdown[%d].value", i), string(b.Value)); err != nil {
			return nil, err
		}
	}

	if err := requireOneOf("stat.breakdownLayout", s.BreakdownLayout, "grouped", "stacked"); err != nil {
		return nil, err
	}

	normalized, err := json.Marshal(d)
	if err != nil {
		return nil, fmt.Errorf("re-encoding normalized stat card: %w", err)
	}
	return normalized, nil
}
