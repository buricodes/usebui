package panel

import (
	"strings"
	"testing"

	"server-bui/internal/models"
)

func TestFitPayloadKeepsAnOrdinaryPageWhole(t *testing.T) {
	page := models.PageRead{
		Sections: []models.PageSection{{Heading: "Laptops", Text: "Three models."}},
		Tables:   []models.PageTable{{Columns: []string{"Name"}, Rows: [][]string{{"Aero"}}, Total: 1}},
	}
	got := FitPayload(models.PanelPayload{Goal: "compare", Page: page})
	if got.Page.Truncated || len(got.Page.Sections) != 1 || len(got.Page.Tables[0].Rows) != 1 {
		t.Fatalf("an ordinary page changed: %+v", got.Page)
	}
}

func TestFitPayloadCutsWhatIsTooBig(t *testing.T) {
	big := strings.Repeat("a", maxSectionChars)
	rows := make([][]string, 0, 2000)
	for range 2000 {
		rows = append(rows, []string{strings.Repeat("b", 99)})
	}
	turns := make([]models.ConversationTurn, 20)
	got := FitPayload(models.PanelPayload{
		Goal: "g",
		Page: models.PageRead{
			Sections: []models.PageSection{{Text: big}, {Text: big}},
			Tables:   []models.PageTable{{Columns: []string{"N"}, Rows: rows, Total: 2000}},
		},
		Linked:      []models.ResearchedPage{{Text: big}, {}, {}, {}},
		Previous:    big,
		RecentTurns: turns,
	})
	if len(got.Page.Sections) != 2 || !got.Page.Truncated || len([]rune(got.Page.Sections[1].Text)) > 1 {
		t.Fatalf("sections not cut to the budget: %d sections", len(got.Page.Sections))
	}
	if n := len(got.Page.Tables[0].Rows); n*100 > maxTableChars || got.Page.Tables[0].Total != 2000 {
		t.Fatalf("table kept %d rows", n)
	}
	if len(got.Linked) != maxLinked || len([]rune(got.Linked[0].Text)) > maxLinkedChars+1 {
		t.Fatalf("linked pages not capped")
	}
	if len([]rune(got.Previous)) > maxPreviousChars+1 || len(got.RecentTurns) != maxRecentTurns {
		t.Fatalf("previous or turns not capped")
	}
}
