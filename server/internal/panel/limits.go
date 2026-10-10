package panel

import (
	"server-bui/internal/models"
	"server-bui/pkg/utils"
)

const (
	maxGoalChars     = 2000
	maxSectionChars  = 48000
	maxTables        = 12
	maxTableChars    = 72000
	maxImages        = 40
	maxLinks         = 60
	maxLinked        = 3
	maxLinkedChars   = 5000
	maxPreviousChars = 16000
	maxSummaryChars  = 4000
	maxRecentTurns   = 8
	maxTurnChars     = 2000
)

func firstOf[T any](items []T, n int) []T {
	if len(items) > n {
		return items[:n]
	}
	return items
}

func fitSections(page *models.PageRead) {
	left := maxSectionChars
	for i, section := range page.Sections {
		size := len([]rune(section.Heading)) + len([]rune(section.Text))
		if size <= left {
			left -= size
			continue
		}
		section.Text = utils.Truncate(section.Text, max(left, 0))
		page.Sections = append(page.Sections[:i:i], section)
		page.Truncated = true
		return
	}
}

func rowSize(row []string) int {
	size := 0
	for _, value := range row {
		size += len([]rune(value)) + 1
	}
	return size
}

func fitTables(tables []models.PageTable) []models.PageTable {
	fitted := make([]models.PageTable, 0, len(tables))
	left := maxTableChars
	for _, table := range firstOf(tables, maxTables) {
		used, keep := rowSize(table.Columns), 0
		for _, row := range table.Rows {
			if used+rowSize(row) > left {
				break
			}
			used += rowSize(row)
			keep++
		}
		if keep == 0 {
			break
		}
		table.Rows = table.Rows[:keep]
		fitted = append(fitted, table)
		left -= used
	}
	return fitted
}

func fitTurns(turns []models.ConversationTurn) []models.ConversationTurn {
	turns = turns[max(len(turns)-maxRecentTurns, 0):]
	fitted := make([]models.ConversationTurn, len(turns))
	for i, turn := range turns {
		turn.User, turn.Bui = utils.Truncate(turn.User, maxTurnChars), utils.Truncate(turn.Bui, maxTurnChars)
		fitted[i] = turn
	}
	return fitted
}

func FitPayload(payload models.PanelPayload) models.PanelPayload {
	payload.Goal = utils.Truncate(payload.Goal, maxGoalChars)
	fitSections(&payload.Page)
	payload.Page.Tables = fitTables(payload.Page.Tables)
	payload.Page.Images = firstOf(payload.Page.Images, maxImages)
	payload.Page.Links = firstOf(payload.Page.Links, maxLinks)
	payload.Linked = firstOf(payload.Linked, maxLinked)
	for i := range payload.Linked {
		payload.Linked[i].Text = utils.Truncate(payload.Linked[i].Text, maxLinkedChars)
	}
	payload.Previous = utils.Truncate(payload.Previous, maxPreviousChars)
	payload.HistorySummary = utils.Truncate(payload.HistorySummary, maxSummaryChars)
	payload.RecentTurns = fitTurns(payload.RecentTurns)
	return payload
}
