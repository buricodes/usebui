package prompt

import (
	"fmt"
	"strings"
	"testing"
	"time"

	"server-bui/internal/models"
)

func TestComposeActMessageKeepsOnlyRecentTurnsShort(t *testing.T) {
	turns := []models.ConversationTurn{
		{User: "first turn", Bui: "dropped"},
		{User: "u2", Bui: "b2"},
		{User: "u3", Bui: "b3", Did: []string{"clicked a thing"}},
		{User: "u4", Bui: strings.Repeat("x", 500), Page: "Inbox"},
		{User: "open the first invoice", Bui: "Opened the Xero one."},
	}
	message := ComposeActMessage(models.ActRequest{Transcript: "and the second one?", RecentTurns: turns}, false, ActExtras{})
	for _, want := range []string{"Recent conversation, oldest first:", `User: "u2"`, `On "Inbox":`, `Bui: "Opened the Xero one."`, `The user just said: "and the second one?"`} {
		if !strings.Contains(message, want) {
			t.Errorf("missing %q in:\n%s", want, message)
		}
	}
	if strings.Contains(message, "dropped") || strings.Contains(message, "clicked a thing") || strings.Contains(message, strings.Repeat("x", 301)) {
		t.Errorf("not compact:\n%s", message)
	}
}

func TestComposeActMessageSteer(t *testing.T) {
	message := ComposeActMessage(models.ActRequest{Round: 2, Goal: "open the invoice email", Steer: "no, the second one", Done: []string{`said "Which one?"`}}, false, ActExtras{})
	for _, want := range []string{`The goal so far: "open the invoice email"`, `1. said "Which one?"`, `The user just said: "no, the second one"`} {
		if !strings.Contains(message, want) {
			t.Errorf("missing %q in:\n%s", want, message)
		}
	}
}

func TestComposeActMessageTabsAndGestures(t *testing.T) {
	tabs := []models.ActTab{{ID: 12, Title: "Gmail - Inbox", Active: true}, {ID: 15, Title: strings.Repeat("Jira board ", 20)}}
	for i := 0; i < 20; i++ {
		tabs = append(tabs, models.ActTab{ID: 100 + i, Title: "Other"})
	}
	tabs[0].Active = false
	tabs[21].Active = true
	req := models.ActRequest{
		Transcript: "what is this?",
		Tabs:       tabs,
		Gestures:   []models.Gesture{{Kind: models.GestureKindRegion, CircledText: "Flexispot E7"}},
	}
	message := ComposeActMessage(req, false, ActExtras{})
	for _, want := range []string{"Tabs: [12] Gmail - Inbox, [15] Jira board", "[119] Other (current)", "and 7 more", `Exact words inside it: "Flexispot E7"`} {
		if !strings.Contains(message, want) {
			t.Errorf("missing %q in:\n%s", want, message)
		}
	}
	if strings.Contains(message, strings.Repeat("Jira board ", 6)) || strings.Contains(message, "[112]") {
		t.Errorf("tabs not compact:\n%s", message)
	}
}

func TestARoundWithoutAScreenshotSaysSo(t *testing.T) {
	req := models.ActRequest{Transcript: "find the price", ShotWidth: 1280, ShotHeight: 579}
	if !strings.Contains(ComposeActMessage(req, false, ActExtras{}), actNoScreenshotLine) {
		t.Fatal("a round without a screenshot should say there is none")
	}
	if strings.Contains(ComposeActMessage(req, true, ActExtras{}), actNoScreenshotLine) {
		t.Fatal("a round with a screenshot should not say there is none")
	}
}

func TestComposeActMessageMemories(t *testing.T) {
	known := []models.Memory{{Kind: models.MemoryKindAboutMe, Personal: true, Title: "Home town", Content: "Pune"}}
	message := ComposeActMessage(models.ActRequest{Transcript: "find cafes near me"}, false, ActExtras{Memories: known})
	if !strings.Contains(message, "What the user asked you to remember:") || !strings.Contains(message, "Home town: Pune") {
		t.Fatalf("memories missing from the round message:\n%s", message)
	}
	if strings.Contains(ComposeActMessage(models.ActRequest{Transcript: "hi"}, false, ActExtras{}), "remember") {
		t.Fatal("memory section shown with no memories")
	}
}

func TestComposeActMessageSpokenActivity(t *testing.T) {
	big := models.ContextNode{Role: "root"}
	for i := 0; i < 60; i++ {
		big.Children = append(big.Children, models.ContextNode{Role: "listitem", Name: fmt.Sprintf("Desk %d", i)})
	}
	req := models.ActRequest{
		Transcript: "compare these two",
		Activity: &models.SpokenActivity{
			Journey: []models.JourneyPage{
				{AtMs: 0, Title: "Search", Address: "shop.test/search", PassedThrough: true},
				{AtMs: 1200, Title: "Flexispot E7", Address: "shop.test/e7", Content: &big},
			},
			PageChanges: []models.PageChange{{AtMs: 3400, Line: "appeared: alert \"Out of stock\""}},
		},
	}
	message := ComposeActMessage(req, true, ActExtras{})
	for _, want := range []string{
		`Page 1, from 0.0 s: "Search" (shop.test/search), passed through`,
		`Page 2, from 1.2 s: "Flexispot E7" (shop.test/e7)`,
		"Desk 39", activityMore,
		"What changed on this page since they arrived on it:",
		`- 3.4 s: appeared: alert "Out of stock"`,
	} {
		if !strings.Contains(message, want) {
			t.Errorf("missing %q in:\n%s", want, message)
		}
	}
	if strings.Contains(message, "Desk 40") {
		t.Error("journey page content not clipped")
	}
	if strings.Contains(ComposeActMessage(models.ActRequest{Transcript: "hi"}, true, ActExtras{}), "while the user was speaking") {
		t.Error("no activity should add no section")
	}
}

func TestFormatHelpersGivesOnlyTheNewestReportsInFull(t *testing.T) {
	helpers := []HelperBrief{
		{ID: "a", Label: "A", Status: models.AgentStatusDone, Result: "a", Report: "first started, finished last", Since: time.Second},
		{ID: "b", Label: "B", Status: models.AgentStatusDone, Result: "b", Report: "finished long ago", Since: 20 * time.Minute},
		{ID: "c", Label: "C", Status: models.AgentStatusRunning},
		{ID: "d", Label: "D", Status: models.AgentStatusDone, Result: "d", Report: "finished a while ago", Since: 5 * time.Minute},
	}
	text := formatHelpers(helpers)
	if strings.Contains(text, "finished long ago") || !strings.Contains(text, "first started, finished last") || !strings.Contains(text, "finished a while ago") {
		t.Fatalf("want the two reports that finished last:\n%s", text)
	}
}

func TestComposeActMessageHelpers(t *testing.T) {
	helpers := []HelperBrief{
		{ID: "a1", Label: "Desks", Status: models.AgentStatusRunning, Now: "Compare prices"},
		{ID: "b2", Label: "Pi price", Status: models.AgentStatusWaiting, Question: "Which shop?"},
		{ID: "c3", Label: "Flights", Status: models.AgentStatusDone, Result: "Tuesday is cheapest.", Since: 3 * time.Minute},
		{ID: "d4", Label: "Hotels", Status: models.AgentStatusDone, Result: "The Ivy wins.", Report: "1. The Ivy, £120\n2. Park Inn, £90"},
	}
	message := ComposeActMessage(models.ActRequest{Transcript: "how's it going"}, true, ActExtras{Helpers: helpers})
	for _, want := range []string{
		"- [a1] Desks: working, now: Compare prices",
		`- [b2] Pi price: waiting for the user to answer "Which shop?"`,
		"- [c3] Flights: finished 3 min ago: Tuesday is cheapest.",
		"  Its full report:\n    1. The Ivy, £120\n    2. Park Inn, £90",
	} {
		if !strings.Contains(message, want) {
			t.Errorf("missing %q in:\n%s", want, message)
		}
	}
}
