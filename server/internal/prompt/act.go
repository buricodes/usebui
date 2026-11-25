package prompt

import (
	"cmp"
	"fmt"
	"slices"
	"strings"
	"unicode/utf8"

	"server-bui/internal/models"
)

const ActPromptVersion = "v16"

var ActSystemInstruction = text("act.md")

func ComposeActMessage(req models.ActRequest, hasScreenshot bool, known ...models.Memory) string {
	sections := []string{actRoundHeader(req)}
	if req.Background {
		sections = append(sections, actBackgroundLine)
	}
	if len(req.Done) > 0 {
		sections = append(sections, "What you already did, oldest first:\n"+numbered(req.Done))
	}
	if req.LastResult != "" {
		sections = append(sections, "What changed after your last round: "+req.LastResult)
	}
	if req.Steer != "" {
		sections = append(sections, "The user just said: "+orNone(req.Steer))
	}
	if len(req.Gestures) > 0 {
		sections = append(sections, FormatGestures(req.Gestures))
	}
	if activity := FormatSpokenActivity(req.Activity); activity != "" {
		sections = append(sections, activity)
	}
	if len(req.RecentTurns) > 0 {
		sections = append(sections, actConversation(req.RecentTurns))
	}
	if len(known) > 0 {
		sections = append(sections, FormatMemories(known))
	}
	if name, ok := deviceNames[req.Device]; ok {
		sections = append(sections, "The user's device: "+name+".")
	}
	if len(req.Tabs) > 0 {
		sections = append(sections, actTabs(req.Tabs))
	}
	sections = append(sections, FormatBrowserContext(req.Context))
	if hasScreenshot {
		sections = append(sections, actScreenshotLine(req.ShotWidth, req.ShotHeight))
	} else {
		sections = append(sections, actNoScreenshotLine)
	}
	return strings.Join(sections, "\n\n")
}

func actRoundHeader(req models.ActRequest) string {
	if req.Steer != "" {
		return fmt.Sprintf("Round %d. The user spoke while the task was running. The goal so far: %s", req.Round, orNone(cmp.Or(req.Goal, req.Transcript)))
	}
	if req.Round == 0 || req.Goal == "" {
		return fmt.Sprintf("Round %d. The user just said: %s", req.Round, orNone(req.Transcript))
	}
	header := fmt.Sprintf("Round %d, continuing the task. The goal: %s", req.Round, orNone(req.Goal))
	if req.Transcript != "" {
		header += fmt.Sprintf("\nThe user's words: %s", orNone(req.Transcript))
	}
	return header
}

func actScreenshotLine(width, height int) string {
	if width <= 0 || height <= 0 {
		return "A screenshot of the visible part of the tab follows."
	}
	return fmt.Sprintf("Screenshot: %d x %d pixels. It shows the visible part of the tab and follows this text; x and y in your actions are pixels in it.", width, height)
}

const (
	actNoScreenshotLine = "No screenshot this round: the tab is not drawn on screen. Work from the page map and use refs; [x, y] targets are not available."
	actBackgroundLine   = "This is a background task in its own tab. The user is doing something else, so speak rarely: no opening line, say only the final result or a blocker. Do not ask questions part way unless you are blocked. Finish with done and a clear summary of the result."
	actMaxTabs          = 15
	actTabTitleRunes    = 60
	actRecentTurns      = 4
	actTurnTextRunes    = 300
	actConversationIn   = "Recent conversation, oldest first:"
)

func actConversation(turns []models.ConversationTurn) string {
	lines := []string{actConversationIn}
	for _, turn := range turns[max(0, len(turns)-actRecentTurns):] {
		if turn.Page != "" {
			lines = append(lines, fmt.Sprintf("On %s:", orNone(clipRunes(turn.Page, actTurnTextRunes))))
		}
		lines = append(lines, "User: "+orNone(clipRunes(turn.User, actTurnTextRunes)), "Bui: "+orNone(clipRunes(turn.Bui, actTurnTextRunes)))
	}
	return strings.Join(lines, "\n")
}

func clipRunes(text string, limit int) string {
	if utf8.RuneCountInString(text) <= limit {
		return text
	}
	return string([]rune(text)[:limit]) + "…"
}

func actTabs(tabs []models.ActTab) string {
	parts := make([]string, 0, min(len(tabs), actMaxTabs)+1)
	for _, tab := range visibleTabs(tabs) {
		part := fmt.Sprintf("[%d] %s", tab.ID, clipRunes(tab.Title, actTabTitleRunes))
		if tab.Active {
			part += " (current)"
		}
		parts = append(parts, part)
	}
	if extra := len(tabs) - actMaxTabs; extra > 0 {
		parts = append(parts, fmt.Sprintf("and %d more", extra))
	}
	return "Tabs: " + strings.Join(parts, ", ")
}

func visibleTabs(tabs []models.ActTab) []models.ActTab {
	if len(tabs) <= actMaxTabs {
		return tabs
	}
	shown := slices.Clone(tabs[:actMaxTabs])
	if active := slices.IndexFunc(tabs, func(tab models.ActTab) bool { return tab.Active }); active >= actMaxTabs {
		shown[actMaxTabs-1] = tabs[active]
	}
	return shown
}

func numbered(lines []string) string {
	out := make([]string, len(lines))
	for i, line := range lines {
		out[i] = fmt.Sprintf("%d. %s", i+1, line)
	}
	return strings.Join(out, "\n")
}
