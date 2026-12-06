package panel

import (
	"strings"
	"testing"

	"server-bui/internal/models"
)

func testSources() Sources {
	page := models.PageRead{
		URL:   "https://help.shop.test/article#top",
		Title: "Returns",
		Site:  "Shop Help",
		Icon:  "https://help.shop.test/icon.png",
		Links: []models.PageLink{
			{Text: "Refund policy", Href: "https://help.shop.test/refunds"},
			{Text: "Returns again", Href: "https://help.shop.test/article"},
			{Text: "Courier tracking", Href: "https://www.courier.test/track"},
		},
	}
	journey := []models.JourneyPage{{Title: "Orders", Address: "https://shop.test/orders"}}
	return NewSources(page, journey)
}

func TestSourcesNumberPageJourneyAndLinks(t *testing.T) {
	list := testSources().list
	if len(list) != 4 {
		t.Fatalf("want 4 sources, got %d: %v", len(list), list)
	}
	if list[0].Site != "Shop Help" || list[0].Icon != "https://help.shop.test/icon.png" {
		t.Fatalf("page source wrong: %+v", list[0])
	}
	if list[1].Title != "Orders" || list[1].Site != "shop.test" {
		t.Fatalf("journey source wrong: %+v", list[1])
	}
	courier := list[3]
	if courier.ID != "s4" || courier.Site != "courier.test" || courier.Icon != "https://courier.test/favicon.ico" {
		t.Fatalf("link source wrong: %+v", courier)
	}
}

func TestCiteKeepsKnownMarkersAndDropsInventedOnes(t *testing.T) {
	out, cited := testSources().Cite([]byte(`{"kind":"paragraph","text":"Refunds take a week [s3, s9]. Tracking is live [s9]. Done."}`))
	if !strings.Contains(string(out), `a week [s3]. Tracking is live. Done.`) {
		t.Fatalf("markers not cleaned: %s", out)
	}
	if len(cited) != 1 || cited[0].Title != "Refund policy" {
		t.Fatalf("citations wrong: %v", cited)
	}
}

func TestCiteWebAddressesOnlyWhenTheyCameBack(t *testing.T) {
	sources := testSources()
	sources.AddWeb(models.PageLink{Text: "BUS guidance", Href: "https://www.gov.uk/bus?a=1&b=2"})
	out, cited := sources.Cite([]byte(`{"text":"The grant is £7,500 [https://www.gov.uk/bus?a=1&b=2]. Made up [https://made.up/x]."}`))
	if !strings.Contains(string(out), `£7,500 [s5]. Made up.`) {
		t.Fatalf("addresses not resolved: %s", out)
	}
	if len(cited) != 1 || cited[0].Site != "gov.uk" {
		t.Fatalf("citations wrong: %v", cited)
	}
}
