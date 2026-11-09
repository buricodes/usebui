package prompt

import (
	"strings"
	"testing"
)

func TestNavigatorMessageListsLaterJobsOnlyWhenThereAreSome(t *testing.T) {
	alone := ComposeNavigatorMessage(NavigatorInput{State: "page"})
	if strings.Contains(alone, "leave them alone now") {
		t.Fatalf("a single job should not mention later jobs:\n%s", alone)
	}
	split := ComposeNavigatorMessage(NavigatorInput{State: "page", Later: []string{"Collapse the sidebar.", "Move the ticket."}})
	for _, want := range []string{"leave them alone now", "1. Collapse the sidebar.", "2. Move the ticket."} {
		if !strings.Contains(split, want) {
			t.Fatalf("missing %q in:\n%s", want, split)
		}
	}
}
