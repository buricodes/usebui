package models

import (
	"strings"
	"testing"

	"github.com/gin-gonic/gin/binding"
)

func TestOversizedSpeechIsRefused(t *testing.T) {
	if err := binding.Validator.ValidateStruct(SpeechRequest{Text: strings.Repeat("a", 1001)}); err == nil {
		t.Error("long speech: accepted, want refused")
	}
}

func TestOversizedContextIsTrimmed(t *testing.T) {
	huge := strings.Repeat("a", 200000)
	children := make([]ContextNode, 5000)
	for i := range children {
		children[i] = ContextNode{Role: "text", Name: huge}
	}
	context := BrowserContext{PrimaryContent: huge, Tree: ContextNode{Role: "root", Children: children}}
	CapContext(&context)
	if len(context.PrimaryContent) != maxPrimaryContentChars {
		t.Fatalf("text not trimmed")
	}
	if n := len(context.Tree.Children); n >= maxContextNodes || n == 0 {
		t.Fatalf("kept %d nodes", n)
	}
	if len(context.Tree.Children[0].Name) != maxNodeTextChars {
		t.Fatalf("node name not trimmed")
	}
}

func TestANormalPageIsLeftAlone(t *testing.T) {
	context := BrowserContext{Title: "Inbox", PrimaryContent: "Hello", Tree: ContextNode{Role: "root", Children: []ContextNode{{Role: "button", Name: "Send"}}}}
	CapContext(&context)
	if context.PrimaryContent != "Hello" || len(context.Tree.Children) != 1 {
		t.Fatalf("changed a normal page: %+v", context)
	}
}
