package prompt

import (
	"strings"
	"testing"

	"server-bui/internal/models"
)

func TestFormatLookupFollowUp(t *testing.T) {
	question := "say whether the Windows download is 64 bit"
	found := FormatLookupFollowUp(models.TaskFollowUp{
		Question: question,
		Kind:     models.FollowUpKindLookup,
		Pages:    []models.ResearchedPage{{Title: "Download", URL: "https://x.io/dl", Text: "game_win64.zip"}},
	}, "")
	for _, want := range []string{question, "The page of this site", "game_win64.zip", "§4.4"} {
		if !strings.Contains(found, want) {
			t.Fatalf("found trailer misses %q:\n%s", want, found)
		}
	}
	notOnSite := FormatLookupFollowUp(models.TaskFollowUp{Question: question, Kind: models.FollowUpKindLookup, NotOnSite: true}, "The developer lists a 64 bit build.")
	for _, want := range []string{"This site does not say.", "A quick web search found", "64 bit build"} {
		if !strings.Contains(notOnSite, want) {
			t.Fatalf("not-on-site trailer misses %q:\n%s", want, notOnSite)
		}
	}
	if strings.Contains(FormatLookupFollowUp(models.TaskFollowUp{Question: question, NotOnSite: true}, ""), "web search") {
		t.Fatal("mentions a web search that did not happen")
	}
}
