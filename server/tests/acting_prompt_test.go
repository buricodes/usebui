package tests

import (
	"os"
	"path/filepath"
	"strings"
	"testing"

	"server-bui/internal/models"
	"server-bui/internal/prompt"
)

func actingPromptFixture(forTurn bool) string {
	yes, no := true, false
	ctx := models.BrowserContext{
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
	interactions := []models.LastInteraction{
		{UserRequest: "open billing", Action: models.BuiActionInput{Type: "click", Target: "#9"}, Events: []models.ObservationEvent{{Type: "TargetNotFound"}}},
		{UserRequest: "write a note", Action: models.BuiActionInput{Type: "fill", Target: "#3", Value: "hi"}, Events: []models.ObservationEvent{{Type: "FieldValueNotConfirmed"}}, Verification: models.ContextVerification{FieldValueConfirmed: &no}},
		{UserRequest: "open billing", Action: models.BuiActionInput{Type: "click", Target: "#1"}, Events: []models.ObservationEvent{{Type: "ModalOpened", Label: "Billing"}}},
		{UserRequest: "close it", Action: models.BuiActionInput{Type: "click", Target: "#4"}, Events: []models.ObservationEvent{{Type: "ModalClosed", Label: "Billing"}}},
		{UserRequest: "save", Action: models.BuiActionInput{Type: "click", Target: "#5"}, Verification: models.ContextVerification{URLChanged: true, TargetFound: &yes}},
		{UserRequest: "save", Action: models.BuiActionInput{Type: "click", Target: "#5"}},
		{
			UserRequest:    "pick March",
			Action:         models.BuiActionInput{Type: "click", Target: "#2"},
			Events:         []models.ObservationEvent{{Type: "FieldValueConfirmed"}},
			ContextChanges: []string{`changed: combobox "Month" from "February" to "March"`},
			Tripwires:      []string{"acted element expanded: false → true"},
			Expected:       "open_menu",
			Steps:          []string{`clicked "Month"`},
			Outcome:        "finished",
		},
	}
	format, formatLast := prompt.FormatBrowserContext, prompt.FormatLastInteraction
	if forTurn {
		format, formatLast = prompt.FormatBrowserContextForTurn, prompt.FormatLastInteractionForTurn
	}
	parts := []string{format(ctx)}
	for _, last := range interactions {
		parts = append(parts, formatLast(last))
	}
	return strings.Join(parts, "\n\n=====\n\n")
}

func TestTurnWordingIsFactual(t *testing.T) {
	text := actingPromptFixture(true)
	for _, actorWording := range []string{"action target", "prefer a target", "propose", "different, more specific target", "treat the goal as satisfied", "—"} {
		if strings.Contains(text, actorWording) {
			t.Errorf("turn wording still contains %q", actorWording)
		}
	}
	for _, fact := range []string{`A dialog titled "Billing" is currently open`, "the target didn't match anything on the page at all", "The fill did not take.", `Observation: a dialog opened ("Billing"). That action appeared to succeed.`, "That action did not appear to change the page."} {
		if !strings.Contains(text, fact) {
			t.Errorf("turn wording is missing %q", fact)
		}
	}
}

func TestActingPromptIsUnchanged(t *testing.T) {
	path := filepath.Join("testdata", "acting_prompt.golden")
	got := actingPromptFixture(false)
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
		t.Errorf("the page and outcome text Jev and annotate read changed; if that is intended, rerun with UPDATE_GOLDEN=1 and run decide-eval\n got: %q\nwant: %q", got, string(want))
	}
}

func TestNonModalPanelDoesNotBlockThePage(t *testing.T) {
	ctx := models.BrowserContext{Tree: models.ContextNode{Role: "group", Children: []models.ContextNode{
		{Role: "dialog", Name: "Subtotal", Children: []models.ContextNode{{Role: "link", Name: "Go to Cart", Ref: "#56"}}},
		{Role: "link", Name: "Under 30,000", Ref: "#300"},
	}}}
	text := prompt.FormatBrowserContext(ctx)
	if strings.Contains(text, "not directly interactable") {
		t.Fatal("a non-modal panel must not tell Jev the page is blocked")
	}
	if !strings.Contains(text, "the rest of the page still works") {
		t.Fatal("a non-modal panel should say the page still works")
	}
}
