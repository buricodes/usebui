package act

import (
	"strings"
	"testing"

	"server-bui/internal/models"
	"server-bui/internal/prompt"
)

func TestAHugePageIsTrimmedToTheRoundLimit(t *testing.T) {
	tree := models.ContextNode{Role: "root"}
	for range 3000 {
		tree.Children = append(tree.Children, models.ContextNode{Role: "link", Name: strings.Repeat("x", 400)})
	}
	req := models.ActRequest{Context: models.BrowserContext{PrimaryContent: strings.Repeat("y", 30000), Tree: tree}}
	if full := prompt.ComposeActMessage(req, false, prompt.ActExtras{}); len(full) <= maxMessageChars {
		t.Fatalf("test page too small: %d", len(full))
	}
	if got := messageWithin(req, false, prompt.ActExtras{}); len(got) > maxMessageChars {
		t.Fatalf("message still %d chars", len(got))
	}
}

func TestANormalPageIsSentWhole(t *testing.T) {
	req := models.ActRequest{Context: models.BrowserContext{PrimaryContent: "hello", Tree: models.ContextNode{Role: "root"}}}
	if messageWithin(req, false, prompt.ActExtras{}) != prompt.ComposeActMessage(req, false, prompt.ActExtras{}) {
		t.Fatal("a small page was changed")
	}
}
