package annotation

import (
	"encoding/json"
	"os"
	"path/filepath"
	"reflect"
	"testing"
)

var stepsCorpus = []string{
	`{"steps":[{"say":"One.","marks":[{"type":"outline","region":"r1"}]},{"say":"Two \"q\" {x} [y].","marks":[]}],"done":true}`,
	`Here: {"intro":{"steps":"not this"},"steps" : [ {"a":[1,{"b":"}"}]} , {"c":"\\"} ]}`,
	`{"steps":[{"say":"unfinished`,
	`{"steps":[]}`,
	`{"nothing":"here"}`,
}

func runSteps(raw string, chunk int) []string {
	var tracker stepTracker
	steps := []string{}
	for start := 0; start < len(raw); start += chunk {
		for _, step := range tracker.Feed(raw[start:min(start+chunk, len(raw))]) {
			steps = append(steps, string(step))
		}
	}
	return steps
}

func TestStepOutputsAreUnchanged(t *testing.T) {
	var got [][]string
	for _, raw := range stepsCorpus {
		whole := runSteps(raw, len(raw))
		for chunk := 1; chunk < len(raw); chunk++ {
			if split := runSteps(raw, chunk); !reflect.DeepEqual(split, whole) {
				t.Fatalf("chunk size %d changed the steps for %q: %q vs %q", chunk, raw, split, whole)
			}
		}
		got = append(got, whole)
	}
	path := filepath.Join("testdata", "steps_golden.json")
	gotJSON, _ := json.MarshalIndent(got, "", "  ")
	if os.Getenv("UPDATE_GOLDEN") == "1" {
		if err := os.WriteFile(path, append(gotJSON, '\n'), 0o644); err != nil {
			t.Fatal(err)
		}
		return
	}
	want, err := os.ReadFile(path)
	if err != nil {
		t.Fatalf("missing golden %s: %v", path, err)
	}
	if string(want) != string(append(gotJSON, '\n')) {
		t.Fatalf("%s changed:\n%s", path, gotJSON)
	}
}
