package panel

import (
	"encoding/json"
	"io"
	"log/slog"
	"os"
	"testing"

	"server-bui/global"
	"server-bui/internal/models"
	"server-bui/internal/panel"
)

func TestMain(m *testing.M) {
	global.Logger = slog.New(slog.NewTextHandler(io.Discard, nil))
	os.Exit(m.Run())
}

func TestBuildStopsTheModelAtThePartCap(t *testing.T) {
	page := models.PageRead{URL: "https://shop.test", Title: "Shop"}
	stops, kept := 0, 0
	b := &build{
		material: panel.NewMaterial(page),
		sources:  panel.NewSources(page, nil),
		stop:     func() { stops++ },
		sink:     Sink{Part: func(int, json.RawMessage, []models.PanelCitation) { kept++ }},
	}
	for range maxParts + 5 {
		b.take(`{"kind":"heading","text":"Hi"}`)
	}
	if kept != maxParts {
		t.Fatalf("kept %d parts, want %d", kept, maxParts)
	}
	if stops != 1 {
		t.Fatalf("stopped the model %d times, want once", stops)
	}
}

func TestTheLinkedCallOffersTheSameToolsButCannotUseThem(t *testing.T) {
	s := &Service{web: panel.WebLimits{Searches: 1}}
	page := models.PageRead{URL: "https://shop.test", Links: []models.PageLink{{Text: "Aero", Href: "https://shop.test/aero"}}}
	sink := Sink{Read: func([]models.PanelCitation) {}}
	first := s.newBuild(models.PanelPayload{Page: page}, sink)
	second := s.newBuild(models.PanelPayload{Page: page, Linked: []models.ResearchedPage{{URL: "https://shop.test/aero"}}}, sink)
	if len(s.firstAttempt(first).tools) != 2 || len(s.firstAttempt(second).tools) != 2 {
		t.Fatal("both calls should offer the read and web tools so the cached page stays valid")
	}
	if !first.canRead || second.canRead || second.canAskWeb {
		t.Fatal("only the first call may ask for more")
	}
}
