package models

import (
	"encoding/json"
	"testing"
)

func TestRefListAcceptsSpacedText(t *testing.T) {
	var action TurnAction
	if err := json.Unmarshal([]byte(`{"type":"research","refs":"#12 #15,#18"}`), &action); err != nil {
		t.Fatal(err)
	}
	if len(action.Refs) != 3 || action.Refs[2] != "#18" {
		t.Fatalf("got %v", action.Refs)
	}
}
