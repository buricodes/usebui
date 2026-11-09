package prompt

import (
	"fmt"
	"strings"

	"server-bui/internal/models"
	"server-bui/internal/panel"
)

const PanelPromptVersion = "v20"

var PanelSystemInstruction = text("panel/system.md")

func formatSections(sections []models.PageSection) string {
	var b strings.Builder
	for _, section := range sections {
		if section.Heading != "" {
			fmt.Fprintf(&b, "## %s\n", section.Heading)
		}
		if section.Text != "" {
			fmt.Fprintf(&b, "%s\n", section.Text)
		}
		b.WriteString("\n")
	}
	return strings.TrimSpace(b.String())
}

func formatTable(index int, table models.PageTable) string {
	title := panel.TableID(index) + ": a table on the page"
	if table.Caption != "" {
		title += fmt.Sprintf(", captioned %q", table.Caption)
	}
	if table.Total > len(table.Rows) {
		title += fmt.Sprintf(" (showing %d of %d rows)", len(table.Rows), table.Total)
	}
	lines := []string{title, strings.Join(table.Columns, " | ")}
	for _, row := range table.Rows {
		lines = append(lines, strings.Join(row, " | "))
	}
	return strings.Join(lines, "\n")
}

func formatImages(images []models.PageImage) string {
	lines := make([]string, 0, len(images))
	for i, image := range images {
		line := fmt.Sprintf("%s: %dx%d", panel.ImageID(i), image.Width, image.Height)
		if image.Alt != "" {
			line += fmt.Sprintf(` alt "%s"`, image.Alt)
		}
		if image.Near != "" {
			line += fmt.Sprintf(` near "%s"`, image.Near)
		}
		lines = append(lines, line)
	}
	return strings.Join(lines, "\n")
}

func formatPage(page models.PageRead) string {
	parts := []string{fmt.Sprintf("Page: %s (%s)", page.Title, page.URL)}
	if text := formatSections(page.Sections); text != "" {
		parts = append(parts, "Page text:\n"+text)
	}
	if page.Truncated {
		parts = append(parts, "The page text was cut short; there is more on the page than shown above.")
	}
	for i, table := range page.Tables {
		parts = append(parts, formatTable(i, table))
	}
	if len(page.Tables) == 0 {
		parts = append(parts, "This page has no tables, so there is no table id to use with \"from\"; write any table yourself.")
	}
	if len(page.Images) > 0 {
		parts = append(parts, "Images:\n"+formatImages(page.Images))
	}
	return strings.Join(parts, "\n\n")
}

func formatLinked(linked []models.ResearchedPage, sources *panel.Sources) string {
	blocks := []string{"Linked pages you asked to read, opened in the user's browser (do not ask to read again):"}
	for _, page := range linked {
		id, known := sources.IDFor(page.URL)
		if !known {
			added, ok := sources.AddWeb(models.PageLink{Text: page.Title, Href: page.URL})
			if !ok {
				continue
			}
			id = added.ID
		}
		blocks = append(blocks, fmt.Sprintf("%s: %q\n%s", id, page.Title, strings.TrimSpace(page.Text)))
	}
	return strings.Join(blocks, "\n\n")
}

func PanelCachePrefix(page models.PageRead) int {
	return len(formatPage(page))
}

func ComposePanelPrompt(payload models.PanelPayload, sources *panel.Sources) string {
	parts := []string{formatPage(payload.Page)}
	if len(payload.Linked) > 0 {
		parts = append(parts, formatLinked(payload.Linked, sources))
	}
	if payload.HistorySummary != "" || len(payload.RecentTurns) > 0 {
		parts = append(parts, FormatConversationMemory(payload.HistorySummary, payload.RecentTurns))
	}
	if lines := sources.Lines(); len(lines) > 0 {
		parts = append(parts, "Sources you can cite, newest visit first:\n"+strings.Join(lines, "\n"))
	}
	if payload.Previous != "" {
		parts = append(parts, "The panel you are changing, as the user has it now:\n"+payload.Previous)
	}
	parts = append(parts, "Goal: "+payload.Goal)
	return strings.Join(parts, "\n\n")
}
