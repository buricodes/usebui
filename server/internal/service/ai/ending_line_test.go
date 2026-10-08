package ai

import "testing"

func TestWithoutDashes(t *testing.T) {
	got := withoutDashes("I found two look-alike dates—which one? Pick one – or both - fine.")
	want := "I found two look-alike dates, which one? Pick one, or both, fine."
	if got != want {
		t.Fatalf("got %q, want %q", got, want)
	}
}
