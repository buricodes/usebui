package prompt

import (
	"strings"
	"testing"

	"server-bui/internal/models"
)

func TestFormatGesturesOnVideo(t *testing.T) {
	at := 83.4
	got := FormatGestures([]models.Gesture{{
		Kind:        models.GestureKindRegion,
		Surface:     models.GestureSurfaceVideo,
		CircledText: "Skip ad",
		VideoTime:   &at,
	}})
	for _, want := range []string{"How: circled an area.", `Exact words inside it: "Skip ad"`, "mostly a video, at 1:23 in the video.", "No page elements found under it."} {
		if !strings.Contains(got, want) {
			t.Fatalf("missing %q in:\n%s", want, got)
		}
	}
}

func TestFormatGesturesInOrder(t *testing.T) {
	got := FormatGestures([]models.Gesture{
		{Kind: models.GestureKindPoint, Surface: models.GestureSurfaceDOM, Candidates: []models.GestureCandidate{{Tag: "span", Text: "$12"}}},
		{Kind: models.GestureKindLine, Surface: models.GestureSurfaceDOM, CircledText: "$16"},
	})
	first, second := strings.Index(got, "Gesture 1:"), strings.Index(got, "Gesture 2:")
	if !strings.HasPrefix(got, "The user made 2 gestures") || first < 0 || second < first {
		t.Fatalf("gestures out of order:\n%s", got)
	}
	if strings.Contains(got, "Under it:") {
		t.Fatalf("page content should not get a surface note:\n%s", got)
	}
}

func TestGesturesOfOldClients(t *testing.T) {
	old := models.TurnPayload{GestureCandidates: []models.GestureCandidate{{Tag: "a"}}}
	got := models.GesturesOf(old)
	if len(got) != 1 || got[0].Kind != "" || len(got[0].Candidates) != 1 {
		t.Fatalf("old candidates not wrapped: %+v", got)
	}
}
