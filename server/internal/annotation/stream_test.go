package annotation

import (
	"reflect"
	"testing"
)

const recordedExplainer = `{"steps":[{"say":"This is the total.","marks":[{"type":"outline","region":"r1"}]},{"say":"And \"this\" one {dips}.","marks":[]}],"done":true}`

func TestStepTrackerAtEverySplitPoint(t *testing.T) {
	want := []string{
		`{"say":"This is the total.","marks":[{"type":"outline","region":"r1"}]}`,
		`{"say":"And \"this\" one {dips}.","marks":[]}`,
	}
	for split := 0; split <= len(recordedExplainer); split++ {
		var tracker stepTracker
		var got []string
		for _, step := range tracker.Feed(recordedExplainer[:split]) {
			got = append(got, string(step))
		}
		for _, step := range tracker.Feed(recordedExplainer[split:]) {
			got = append(got, string(step))
		}
		if !reflect.DeepEqual(got, want) {
			t.Fatalf("split at %d: got %q", split, got)
		}
	}
}

func TestStepTrackerCharByChar(t *testing.T) {
	var tracker stepTracker
	count := 0
	for i := range recordedExplainer {
		count += len(tracker.Feed(recordedExplainer[i : i+1]))
	}
	if count != 2 {
		t.Errorf("got %d steps, want 2", count)
	}
}
