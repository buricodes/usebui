package prompt

import (
	"fmt"
	"strings"

	"server-bui/internal/models"
)

const (
	activityPageLines   = 40
	activityChangeLines = 12
	activityTotalLines  = 160
	activityMore        = "(more not shown)"
)

func FormatSpokenActivity(activity *models.SpokenActivity) string {
	if activity == nil {
		return ""
	}
	var lines []string
	if len(activity.Journey) > 0 {
		lines = append(lines, "Pages the user went through while speaking, before the page they are on now, in order (seconds after they started speaking):")
		for i, page := range activity.Journey {
			lines = append(lines, journeyPageLines(i+1, page)...)
		}
	}
	if len(activity.PageChanges) > 0 {
		heading := "What changed on this page while the user was speaking, in order (seconds after they started speaking):"
		if len(activity.Journey) > 0 {
			heading = "What changed on this page since they arrived on it:"
		}
		lines = append(lines, heading)
		lines = append(lines, changeLines(activity.PageChanges, "")...)
	}
	return strings.Join(clipLines(lines, activityTotalLines), "\n")
}

func journeyPageLines(number int, page models.JourneyPage) []string {
	header := fmt.Sprintf("Page %d, from %s: \"%s\" (%s)", number, seconds(page.AtMs), page.Title, page.Address)
	if page.PassedThrough {
		return []string{header + ", passed through on the way, nothing done there"}
	}
	lines := []string{header}
	if page.Content != nil {
		lines = append(lines, "  It showed:")
		lines = append(lines, contentLines(*page.Content, 2, activityPageLines)...)
	}
	if len(page.Changes) > 0 {
		lines = append(lines, "  What changed there:")
		lines = append(lines, changeLines(page.Changes, "  ")...)
	}
	return lines
}

func changeLines(changes []models.PageChange, indent string) []string {
	var lines []string
	for _, change := range changes {
		line := fmt.Sprintf("%s- %s: %s", indent, seconds(change.AtMs), change.Line)
		if change.Content == nil {
			lines = append(lines, line)
			continue
		}
		lines = append(lines, line+", it showed:")
		lines = append(lines, contentLines(*change.Content, len(indent)/2+2, activityChangeLines)...)
	}
	return lines
}

func contentLines(content models.ContextNode, depth, limit int) []string {
	var lines []string
	for _, child := range content.Children {
		renderContextNode(child, depth, &lines)
	}
	return clipLines(lines, limit)
}

func clipLines(lines []string, limit int) []string {
	if len(lines) <= limit {
		return lines
	}
	return append(lines[:limit:limit], activityMore)
}

func seconds(ms int) string {
	return fmt.Sprintf("%.1f s", float64(ms)/1000)
}
