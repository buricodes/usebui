package models

import (
	"strings"
	"testing"

	"github.com/gin-gonic/gin/binding"
)

func TestOversizedCompletionRequestsAreRefused(t *testing.T) {
	values := map[string]string{}
	for i := range 31 {
		values[strings.Repeat("k", i+1)] = "v"
	}
	cases := map[string]any{
		"long goal":       FieldValueRequest{Goal: strings.Repeat("a", 2001), FieldLabel: "Name"},
		"too many values": FieldValueRequest{Goal: "g", FieldLabel: "Name", Values: values},
		"long value":      TaskStepsRequest{Goal: "g", Values: map[string]string{"k": strings.Repeat("a", 8001)}},
		"long form value": FillPlanRequest{Goal: "g", Fields: []FillPlanField{{Ref: "#1"}}, FormValues: []FormValue{{Label: "x", Value: strings.Repeat("a", 401)}}},
		"long speech":     SpeechRequest{Text: strings.Repeat("a", 1001)},
	}
	for name, request := range cases {
		if err := binding.Validator.ValidateStruct(request); err == nil {
			t.Errorf("%s: accepted, want refused", name)
		}
	}
}

func TestNormalCompletionRequestsPass(t *testing.T) {
	request := FieldValueRequest{
		Goal:       "Create Pro at $16",
		FieldLabel: "Price",
		Values:     map[string]string{"price": "16"},
		FormValues: []FormValue{{Label: "Product Name", Value: "Pro"}},
		Progress:   []string{`clicked "Add Product"`},
	}
	if err := binding.Validator.ValidateStruct(request); err != nil {
		t.Fatalf("refused a normal request: %v", err)
	}
}

func TestOversizedTurnPayloadsAreTrimmed(t *testing.T) {
	huge := strings.Repeat("a", 200000)
	children := make([]ContextNode, 5000)
	for i := range children {
		children[i] = ContextNode{Role: "text", Name: huge}
	}
	payload := TurnPayload{
		Context:     BrowserContext{PrimaryContent: huge, Tree: ContextNode{Role: "root", Children: children}},
		Transcript:  huge,
		RecentTurns: make([]ConversationTurn, 50),
		FollowUp:    &TaskFollowUp{Pages: []ResearchedPage{{Text: huge}, {}, {}, {}, {}, {}}},
	}
	CapTurnPayload(&payload)
	if len(payload.Context.PrimaryContent) != maxPrimaryContentChars || len(payload.Transcript) != maxTranscriptChars {
		t.Fatalf("text not trimmed")
	}
	if n := len(payload.Context.Tree.Children); n >= maxContextNodes || n == 0 {
		t.Fatalf("kept %d nodes", n)
	}
	if len(payload.Context.Tree.Children[0].Name) != maxNodeTextChars {
		t.Fatalf("node name not trimmed")
	}
	if len(payload.RecentTurns) != maxRecentTurns || len(payload.FollowUp.Pages) != maxResearchedPages {
		t.Fatalf("lists not trimmed")
	}
}

func TestANormalPageIsLeftAlone(t *testing.T) {
	payload := TurnPayload{Context: BrowserContext{Title: "Inbox", PrimaryContent: "Hello", Tree: ContextNode{Role: "root", Children: []ContextNode{{Role: "button", Name: "Send"}}}}}
	CapTurnPayload(&payload)
	if payload.Context.PrimaryContent != "Hello" || len(payload.Context.Tree.Children) != 1 {
		t.Fatalf("changed a normal page: %+v", payload.Context)
	}
}
