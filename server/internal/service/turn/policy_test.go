package turn

import (
	"testing"

	"server-bui/internal/models"
)

func TestValidateOpenTurn(t *testing.T) {
	open := func(url string) turnCompletion {
		return turnCompletion{TurnAction: models.TurnAction{Type: models.TurnTypeOpen, Text: "Off we go.", URL: url}, Summary: "s"}
	}
	if problems := validateTurnCompletion(open("https://github.com/org/repo"), "type"); len(problems) != 0 {
		t.Fatalf("a web address should pass, got %v", problems)
	}
	for _, bad := range []string{"", "github.com/org/repo", "javascript:alert(1)", "file:///etc/hosts"} {
		if problems := validateTurnCompletion(open(bad), "type"); len(problems) == 0 {
			t.Fatalf("%q should be refused", bad)
		}
	}
	reply := turnCompletion{TurnAction: models.TurnAction{Type: models.TurnTypeReply, Text: "hi", URL: "https://a.b"}, Summary: "s"}
	if problems := validateTurnCompletion(reply, "type"); len(problems) == 0 {
		t.Fatal("a url on a reply should be refused")
	}
}

func TestValidateResearchTurn(t *testing.T) {
	research := func(refs ...string) turnCompletion {
		return turnCompletion{TurnAction: models.TurnAction{Type: models.TurnTypeResearch, Text: "Let me peek.", Goal: "which suits a couple", Refs: refs}, Summary: "s"}
	}
	if problems := validateTurnCompletion(research("#1", "#2"), "type"); len(problems) != 0 {
		t.Fatalf("two refs should pass, got %v", problems)
	}
	if problems := validateTurnCompletion(research(), "type"); len(problems) == 0 {
		t.Fatal("no refs should be refused")
	}
	if problems := validateTurnCompletion(research("#1", "#2", "#3", "#4"), "type"); len(problems) == 0 {
		t.Fatal("more than three refs should be refused")
	}
}

func TestValidatePanelRefs(t *testing.T) {
	panel := func(refs ...string) turnCompletion {
		return turnCompletion{TurnAction: models.TurnAction{Type: models.TurnTypePanel, Text: "Updating it.", Goal: "only laptops under $500", Refs: refs}, Summary: "s"}
	}
	for _, good := range [][]string{nil, {"P2"}} {
		if problems := validateTurnCompletion(panel(good...), "type"); len(problems) != 0 {
			t.Fatalf("%q should pass, got %v", good, problems)
		}
	}
	for _, bad := range [][]string{{"P2.3"}, {"P1", "P2"}, {"#4"}} {
		if problems := validateTurnCompletion(panel(bad...), "type"); len(problems) == 0 {
			t.Fatalf("%q should be refused", bad)
		}
	}
}

func TestSafeFinalActionOnlyOnDoing(t *testing.T) {
	turn := func(kind models.TurnType, mode models.TurnMode) turnCompletion {
		return turnCompletion{TurnAction: models.TurnAction{Type: kind, Mode: mode, FinalAction: models.FinalActionDelete}}
	}
	if got := withSafeFinalAction(turn(models.TurnTypeDoing, "")).FinalAction; got != models.FinalActionDelete {
		t.Fatalf("a doing turn keeps its final action, got %q", got)
	}
	for _, bad := range []turnCompletion{turn(models.TurnTypeReply, ""), turn(models.TurnTypeDoing, models.TurnModeDemo)} {
		if got := withSafeFinalAction(bad).FinalAction; got != "" {
			t.Fatalf("%s %s should lose its final action, got %q", bad.Type, bad.Mode, got)
		}
	}
}
