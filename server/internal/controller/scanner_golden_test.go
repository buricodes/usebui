package controller

import (
	"encoding/json"
	"os"
	"path/filepath"
	"reflect"
	"testing"

	"server-bui/pkg/jsonscan"
)

var replyCorpus = []string{
	`{"type":"reply","summary":"s","text":"Sure. That works! Ready?"}`,
	`{"type":"reply","blocks":[{"kind":"list","text":"inner. not spoken","items":["a]b","c{d"]}],"text":"Here you go. Two items."}`,
	`{"type":"doing","plan":{"text":"nested text. ignored"},"text":"On it. Opening \"Inbox\" now.","goal":"open inbox"}`,
	`{"type":"reply","text":"Path is C:\\temp\\x. Line one\nLine two\tTabbed. Slash \/ ok."}`,
	`Sure! {"type":"reply","text":"Wrapped in prose. Fine","blocks":[]} trailing`,
	`{"type" : "reply", "text" : "Spaced key. Works too", "blocks" : [ {"a":"]"} , {"b":"[\"x\"]"} ]}`,
	`{"type":"reply","text":"Unfinished sentence without an end`,
	`{"type":"reply","blocks":[{"x":1},`,
	`{"summary":"has \"text\": inside","text":"Real text. Yes."}`,
}

type trackerOutput struct {
	Sentences []string `json:"sentences"`
	Blocks    string   `json:"blocks"`
	HasBlocks bool     `json:"hasBlocks"`
	Depths    []int    `json:"depths"`
}

func runTracker(reply string, chunk int) trackerOutput {
	ch := make(chan string, 256)
	tracker := newSentenceTracker(ch)
	for start := 0; start < len(reply); start += chunk {
		tracker.onDelta(reply[start:min(start+chunk, len(reply))])
	}
	tracker.flush()
	close(ch)
	out := trackerOutput{Sentences: []string{}}
	for sentence := range ch {
		out.Sentences = append(out.Sentences, sentence)
	}
	blocks, ok := tracker.Blocks()
	out.Blocks, out.HasBlocks = string(blocks), ok
	for pos := 0; pos <= len(reply); pos++ {
		out.Depths = append(out.Depths, jsonscan.DepthAt(reply, pos))
	}
	return out
}

func TestTrackerOutputsAreUnchanged(t *testing.T) {
	var got []trackerOutput
	for _, reply := range replyCorpus {
		whole := runTracker(reply, len(reply))
		for chunk := 1; chunk < len(reply); chunk++ {
			if split := runTracker(reply, chunk); !reflect.DeepEqual(split, whole) {
				t.Fatalf("chunk size %d changed the output for %q:\n%+v\nvs\n%+v", chunk, reply, split, whole)
			}
		}
		got = append(got, whole)
	}
	checkScannerGolden(t, filepath.Join("testdata", "tracker_golden.json"), got)
}

func checkScannerGolden(t *testing.T, path string, got any) {
	t.Helper()
	gotJSON, _ := json.MarshalIndent(got, "", "  ")
	if os.Getenv("UPDATE_GOLDEN") == "1" {
		if err := os.WriteFile(path, append(gotJSON, '\n'), 0o644); err != nil {
			t.Fatal(err)
		}
		return
	}
	want, err := os.ReadFile(path)
	if err != nil {
		t.Fatalf("missing golden %s (run with UPDATE_GOLDEN=1): %v", path, err)
	}
	if string(want) != string(append(gotJSON, '\n')) {
		t.Fatalf("%s changed:\n%s", path, gotJSON)
	}
}
