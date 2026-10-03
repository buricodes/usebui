package controller

import (
	"reflect"
	"testing"
)

func collectSentences(deltas ...string) []string {
	ch := make(chan string, 64)
	tracker := newSentenceTracker(ch)
	for _, delta := range deltas {
		tracker.onDelta(delta)
	}
	tracker.flush()
	close(ch)
	var sentences []string
	for sentence := range ch {
		sentences = append(sentences, sentence)
	}
	return sentences
}

func TestSentenceTrackerSplitsReplyText(t *testing.T) {
	cases := []struct {
		name   string
		deltas []string
		want   []string
	}{
		{
			name:   "plain sentences",
			deltas: []string{`{"type":"reply","text":"Sure. That works! Ready?"}`},
			want:   []string{"Sure.", "That works!", "Ready?"},
		},
		{
			name:   "ellipsis stays with its sentence",
			deltas: []string{`{"type":"reply","text":"Hmm, wait... Let me check. Done"}`},
			want:   []string{"Hmm, wait...", "Let me check.", "Done"},
		},
		{
			name:   "ellipsis before lowercase continues the sentence",
			deltas: []string{`{"type":"reply","text":"So... maybe not. Okay"}`},
			want:   []string{"So... maybe not.", "Okay"},
		},
		{
			name:   "repeated marks stay together",
			deltas: []string{`{"type":"reply","text":"Really?! Wow. Fine"}`},
			want:   []string{"Really?!", "Wow.", "Fine"},
		},
		{
			name:   "punctuation only pieces are dropped",
			deltas: []string{`{"type":"reply","text":"Right. ... Next one"}`},
			want:   []string{"Right.", "Next one"},
		},
		{
			name:   "abbreviations and decimals do not split",
			deltas: []string{`{"type":"reply","text":"Dr. Smith paid 3.5 pounds in the U.S. today. Yes"}`},
			want:   []string{"Dr. Smith paid 3.5 pounds in the U.S. today.", "Yes"},
		},
		{
			name:   "ellipsis split across deltas",
			deltas: []string{`{"type":"reply","text":"Hmm, wait.`, `.`, `. Let me check."}`},
			want:   []string{"Hmm, wait...", "Let me check."},
		},
		{
			name:   "escaped quotes and newlines",
			deltas: []string{`{"type":"reply","text":"He said \"hi\".\nThen left"}`},
			want:   []string{`He said "hi".`, "Then left"},
		},
		{
			name:   "text nested in blocks is ignored",
			deltas: []string{`{"type":"reply","blocks":[{"data":{"text":"Nope."}}],"text":"Real reply."}`},
			want:   []string{"Real reply."},
		},
	}
	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			got := collectSentences(tc.deltas...)
			if !reflect.DeepEqual(got, tc.want) {
				t.Errorf("got %q, want %q", got, tc.want)
			}
		})
	}
}

func TestSentenceTrackerDecodesUnicodeEscapes(t *testing.T) {
	reply := `{"type":"reply","text":"It’s in the café. Done 😀"}`
	want := []string{"It’s in the café.", "Done 😀"}
	for chunk := 1; chunk <= len(reply); chunk++ {
		var deltas []string
		for start := 0; start < len(reply); start += chunk {
			deltas = append(deltas, reply[start:min(start+chunk, len(reply))])
		}
		if got := collectSentences(deltas...); !reflect.DeepEqual(got, want) {
			t.Fatalf("chunk %d: got %q", chunk, got)
		}
	}
}
