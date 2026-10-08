package models

import (
	"encoding/json"
	"testing"
)

func TestBlockWithEmptyDataDecodes(t *testing.T) {
	var block UIBlockInstruction
	raw := `{"kind":"text","component":"","data":"","caption":"","text":"Best pick: Forth House","afterSentence":1}`
	if err := json.Unmarshal([]byte(raw), &block); err != nil {
		t.Fatalf("empty data should decode, got %v", err)
	}
	if block.Data != nil || block.Text != "Best pick: Forth House" {
		t.Fatalf("unexpected block %+v", block)
	}
}

func TestRefListAcceptsSpacedText(t *testing.T) {
	var action TurnAction
	if err := json.Unmarshal([]byte(`{"type":"research","refs":"#12 #15,#18"}`), &action); err != nil {
		t.Fatal(err)
	}
	if len(action.Refs) != 3 || action.Refs[2] != "#18" {
		t.Fatalf("got %v", action.Refs)
	}
}
