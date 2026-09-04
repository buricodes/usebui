package uicomponent

import (
	"encoding/json"
	"fmt"
	"sort"
)

type Spec struct {
	Name     string
	validate func(json.RawMessage) (json.RawMessage, error)
}

func (s Spec) Validate(data json.RawMessage) (json.RawMessage, error) {
	normalized, err := s.validate(data)
	if err != nil {
		return nil, fmt.Errorf("%s: %w", s.Name, err)
	}
	return normalized, nil
}

var registry = map[string]Spec{
	"StatCard":         {Name: "StatCard", validate: validateStatCard},
	"TrendCard":        {Name: "TrendCard", validate: validateTrendCard},
	"WorkingOnItCard":  {Name: "WorkingOnItCard", validate: validateWorkingOnItCard},
	"ShowMeOnPageCard": {Name: "ShowMeOnPageCard", validate: validateShowMeOnPageCard},
	"TipCallout":       {Name: "TipCallout", validate: validateTipCallout},
	"SummaryCard":      {Name: "SummaryCard", validate: validateSummaryCard},
}

func Lookup(name string) (Spec, bool) {
	s, ok := registry[name]
	return s, ok
}

func Names() []string {
	names := make([]string, 0, len(registry))
	for name := range registry {
		names = append(names, name)
	}
	sort.Strings(names)
	return names
}
