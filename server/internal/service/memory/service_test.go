package memory

import "testing"

func TestSearchQueryKeepsMeaningfulWordsOnce(t *testing.T) {
	got := SearchQuery("Is this better than the Aero 14 laptop I saved? The AERO one.")
	want := "better | aero | laptop | saved"
	if got != want {
		t.Fatalf("got %q want %q", got, want)
	}
	if SearchQuery("hi, ok") != "" {
		t.Fatal("short words made a query")
	}
}
