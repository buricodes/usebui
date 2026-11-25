package prompt

import (
	"os"
	"path/filepath"
	"strings"
	"testing"

	"server-bui/internal/models"
)

func browserContextFixture() models.BrowserContext {
	return models.BrowserContext{
		URL:            "https://example.com/settings",
		Title:          "Account settings",
		Selection:      "Pro plan",
		PrimaryContent: "Manage your plan and invoices.",
		FocusedElement: &models.FocusedElementInfo{Type: "input", Label: "Invoice note", Value: "Paid by card"},
		Tree: models.ContextNode{Role: "root", Children: []models.ContextNode{
			{Role: "heading", Name: "Account settings"},
			{Role: "button", Name: "Choose plan", Ref: "#1"},
			{Role: "dialog", Name: "Billing", Modal: true, Children: []models.ContextNode{
				{Role: "combobox", Name: "Month", Ref: "#2", Value: "March", Expanded: true},
				{Role: "textbox", Name: "Invoice note", Ref: "#3", Required: true},
				{Role: "button", Name: "Close", Ref: "#4", Disabled: true},
			}},
		}},
	}
}

func TestBrowserContextIsUnchanged(t *testing.T) {
	path := filepath.Join("testdata", "browser_context.golden")
	got := FormatBrowserContext(browserContextFixture())
	if os.Getenv("UPDATE_GOLDEN") == "1" {
		if err := os.WriteFile(path, []byte(got), 0o644); err != nil {
			t.Fatal(err)
		}
	}
	want, err := os.ReadFile(path)
	if err != nil {
		t.Fatal(err)
	}
	if got != string(want) {
		t.Errorf("the page text act and annotate read changed; if that is intended, rerun with UPDATE_GOLDEN=1\n got: %q\nwant: %q", got, string(want))
	}
}

func TestNonModalPanelDoesNotBlockThePage(t *testing.T) {
	ctx := models.BrowserContext{Tree: models.ContextNode{Role: "group", Children: []models.ContextNode{
		{Role: "dialog", Name: "Subtotal", Children: []models.ContextNode{{Role: "link", Name: "Go to Cart", Ref: "#56"}}},
		{Role: "link", Name: "Under 30,000", Ref: "#300"},
	}}}
	text := FormatBrowserContext(ctx)
	if strings.Contains(text, "not directly interactable") {
		t.Fatal("a non-modal panel must not say the page is blocked")
	}
	if !strings.Contains(text, "the rest of the page still works") {
		t.Fatal("a non-modal panel should say the page still works")
	}
}

func TestFormatConversationMemoryShowsWhatTheUserDid(t *testing.T) {
	text := FormatConversationMemory("", []models.ConversationTurn{{
		User: "I am doing something and",
		Bui:  "I think I lost you there.",
		Page: "Young People",
		Did:  []string{`went to "Dashboard"`, `went to "Calendar" (passed through)`},
	}})
	userAt := strings.Index(text, "User:")
	didAt := strings.Index(text, `- went to "Calendar" (passed through)`)
	buiAt := strings.Index(text, "Bui:")
	if userAt < 0 || didAt < userAt || buiAt < didAt {
		t.Fatalf("what the user did should sit between their words and Bui's reply:\n%s", text)
	}
}
