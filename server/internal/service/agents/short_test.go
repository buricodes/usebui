package agents

import (
	"strings"
	"testing"
)

func TestAFreeReportKeepsOnlyTheOpeningAnswer(t *testing.T) {
	report := "# Standing desks\n\nThe Atlas Lift is my pick at £349.\n\n| Desk | Price |\n|---|---|\n| Atlas | £349 |\n\n1. Atlas Lift [shop](https://a.example)"
	got := shortReport(report)
	want := "# Standing desks\n\nThe Atlas Lift is my pick at £349.\n\n" + fullReportLine
	if got != want {
		t.Fatalf("got %q", got)
	}
}

func TestALongOpeningIsCut(t *testing.T) {
	got := shortReport(strings.Repeat("word ", 200))
	if len([]rune(got)) > shortReportChars+len([]rune(fullReportLine))+5 {
		t.Fatalf("too long: %d", len(got))
	}
}
