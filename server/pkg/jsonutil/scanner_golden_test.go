package jsonutil

import (
	"encoding/json"
	"os"
	"path/filepath"
	"testing"
)

var repairCorpus = []string{
	`{"type":"reply","text":"ok"}`,
	`{"type":"reply","text":"ok"}, "extra":1}`,
	`{"a":{"b":1}}, "c":[1,2]}`,
	`{"a":"has } and ] inside", "b":[{"c":"\"}"}]}`,
	`prose {"first":{"x":1}} then {"second":2}`,
	`{"unclosed":{"x":1}`,
	`{"text":"She said "hi" to me","type":"reply"}`,
	`no braces at all`,
	`{"esc":"back\\slash \"q\" end"}`,
}

type repairOutput struct {
	PrematureClose string `json:"prematureClose"`
	FirstObject    string `json:"firstObject"`
	Decoded        string `json:"decoded"`
}

func TestRepairOutputsAreUnchanged(t *testing.T) {
	var got []repairOutput
	for _, raw := range repairCorpus {
		var decoded any
		decodedText := "error"
		if err := DecodeLenient(raw, &decoded); err == nil {
			b, _ := json.Marshal(decoded)
			decodedText = string(b)
		}
		got = append(got, repairOutput{
			PrematureClose: string(RepairPrematureClose([]byte(raw))),
			FirstObject:    string(ExtractFirstObject(raw)),
			Decoded:        decodedText,
		})
	}
	path := filepath.Join("testdata", "repair_golden.json")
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
