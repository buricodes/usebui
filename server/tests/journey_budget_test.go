package tests

import (
	"strings"
	"testing"

	"server-bui/internal/models"
	"server-bui/internal/prompt"
)

func bigPage(title string, items int) models.JourneyPage {
	children := []models.ContextNode{{Role: "heading", Name: title}}
	for i := 0; i < items; i++ {
		children = append(children, models.ContextNode{Role: "link", Name: strings.Repeat("x", 40)})
	}
	return models.JourneyPage{
		Title:   title,
		Address: "example.com/" + title,
		Content: &models.ContextNode{Role: "root", Children: children},
		Changes: []models.PageChange{{AtMs: 1000, Line: `opened: dialog "Help"`, Content: &models.ContextNode{Role: "dialog", Children: children[:3]}}},
	}
}

func TestFitSpokenActivityLeavesSmallJourneysAlone(t *testing.T) {
	activity := models.SpokenActivity{Journey: []models.JourneyPage{bigPage("one", 3)}}
	fitted, shrunk := prompt.FitSpokenActivity(activity, 80000)
	if shrunk != 0 || fitted.Journey[0].Content != activity.Journey[0].Content {
		t.Fatalf("small journey was changed, shrunk %d", shrunk)
	}
}

func TestFitSpokenActivityShrinksOldestFirst(t *testing.T) {
	activity := models.SpokenActivity{
		Journey:     []models.JourneyPage{bigPage("first", 200), bigPage("second", 200)},
		PageChanges: []models.PageChange{{AtMs: 9000, Line: "changed: checkbox \"Urgent\" checked"}},
	}
	full := len(prompt.FormatSpokenActivity(activity))
	fitted, shrunk := prompt.FitSpokenActivity(activity, full-5000)
	text := prompt.FormatSpokenActivity(fitted)
	if len(text) > full-5000 {
		t.Fatalf("still over budget: %d", len(text))
	}
	if shrunk != 1 {
		t.Fatalf("expected only the oldest page shrunk, got %d", shrunk)
	}
	if !strings.Contains(text, "other items not shown") || !strings.Contains(text, `heading "first"`) {
		t.Fatalf("oldest page lost its headings or the notice:\n%s", text)
	}
	if strings.Count(text, strings.Repeat("x", 40)) < 200 {
		t.Fatal("the newer page was shrunk")
	}
	if !strings.Contains(text, `checkbox "Urgent" checked`) {
		t.Fatal("current page changes were dropped")
	}
	if activity.Journey[0].Content.Children[1].Role != "link" {
		t.Fatal("the original activity was modified")
	}
}

func TestFitSpokenActivityKeepsChangeLinesWhenFarOver(t *testing.T) {
	activity := models.SpokenActivity{Journey: []models.JourneyPage{bigPage("first", 300), bigPage("second", 300)}}
	fitted, shrunk := prompt.FitSpokenActivity(activity, 300)
	text := prompt.FormatSpokenActivity(fitted)
	if shrunk != 2 || !strings.Contains(text, `opened: dialog "Help"`) || strings.Contains(text, "it showed:") {
		t.Fatalf("expected both pages at title and change lines only, shrunk %d:\n%s", shrunk, text)
	}
}
