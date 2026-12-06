package annotation

import "testing"

func TestRelationMarkEmpty(t *testing.T) {
	if !(relationMark{}).empty() {
		t.Error("a mark with no relation fields should be empty")
	}
	for name, mark := range map[string]relationMark{
		"from":          {From: "a"},
		"through":       {Through: "a"},
		"parallel":      {Parallel: "a"},
		"perpendicular": {Perpendicular: "a"},
		"between":       {Between: []string{"a", "b"}},
		"along":         {Along: "a"},
	} {
		if mark.empty() {
			t.Errorf("a mark with only %s set should not be empty", name)
		}
	}
}
