package prompt

import (
	"strings"
	"testing"

	"server-bui/internal/models"
	"server-bui/internal/panel"
)

func TestComposePanelPromptCarriesThePanelBeingChanged(t *testing.T) {
	page := models.PageRead{Title: "Laptops", URL: "https://shop.test/laptops"}
	sources := panel.NewSources(page, nil)
	payload := models.PanelPayload{Goal: "only laptops under $500", Page: page, Previous: "## Laptops\n\n| Name | Price |"}
	message := ComposePanelPrompt(payload, &sources)
	changing := strings.Index(message, "The panel you are changing, as the user has it now:\n## Laptops")
	if changing < 0 || changing > strings.Index(message, "Goal: only laptops under $500") {
		t.Fatalf("the panel being changed should come just before the goal:\n%s", message)
	}
	if strings.Contains(ComposePanelPrompt(models.PanelPayload{Goal: "g", Page: page}, &sources), "you are changing") {
		t.Fatal("a new panel should not mention a panel being changed")
	}
}

func TestPanelCachePrefixIsTheSamePageOnEveryCall(t *testing.T) {
	page := models.PageRead{Title: "Laptops", URL: "https://shop.test/laptops", Sections: []models.PageSection{{Text: "Three models."}}}
	first := models.PanelPayload{Goal: "compare", Page: page}
	second := models.PanelPayload{Goal: "compare", Page: page, Linked: []models.ResearchedPage{{URL: "https://shop.test/aero", Title: "Aero", Text: "Two years warranty"}}}
	firstSources, secondSources := panel.NewSources(page, nil), panel.NewSources(page, nil)
	a, b := ComposePanelPrompt(first, &firstSources), ComposePanelPrompt(second, &secondSources)
	prefix := PanelCachePrefix(page)
	if a[:prefix] != b[:prefix] || !strings.Contains(a[:prefix], "Three models.") || !strings.HasPrefix(a[prefix:], "\n\n") {
		t.Fatalf("the cached prefix should be the page and nothing after it:\n%q", a[:prefix])
	}
}
