package turn

import (
	"fmt"
	"testing"

	"server-bui/internal/models"
)

func validationCases() map[string]turnCompletion {
	action := func(a models.TurnAction) turnCompletion { return turnCompletion{TurnAction: a, Summary: "s"} }
	return map[string]turnCompletion{
		"unknown":        {TurnAction: models.TurnAction{Type: "dance"}},
		"reply mixed":    action(models.TurnAction{Type: models.TurnTypeReply, Goal: "g", Synonyms: []string{"a"}, FinalAction: "send", Values: map[string]string{"a": "b"}, AnswerAfter: "x", URL: "https://a.b", Refs: []string{"#1"}}),
		"doing demo":     action(models.TurnAction{Type: models.TurnTypeDoing, Goal: "g", FinalAction: "send", Mode: "demo"}),
		"discover":       action(models.TurnAction{Type: models.TurnTypeDiscover, Goal: "g", Synonyms: []string{"a", "b", "c", "d", "e", "f", "g", "h", "i", "j"}}),
		"annotate text":  action(models.TurnAction{Type: models.TurnTypeAnnotate, Goal: "g", Text: "hi"}),
		"discover ask":   action(models.TurnAction{Type: models.TurnTypeDiscover, Goal: "g", Text: "One sec.", AnswerAfter: "say whether it is 64 bit"}),
		"open bad":       action(models.TurnAction{Type: models.TurnTypeOpen, URL: "nope"}),
		"task missing":   action(models.TurnAction{Type: models.TurnTypeBackgroundTask}),
		"panel no goal":  {TurnAction: models.TurnAction{Type: models.TurnTypePanel, Refs: []string{"P1.2"}}},
		"forget bad ref": action(models.TurnAction{Type: models.TurnTypeForget, Refs: []string{"#2"}}),
	}
}

func TestValidationMessagesStayTheSame(t *testing.T) {
	want := map[string]string{
		"annotate text":  `["first key was \"goal\", not \"type\"" "text set on annotate"]`,
		"discover":       `["first key was \"goal\", not \"type\"" "10 synonyms, max 5" "discover without text"]`,
		"discover ask":   `["first key was \"goal\", not \"type\""]`,
		"doing demo":     `["first key was \"goal\", not \"type\"" "finalAction set in demo mode"]`,
		"forget bad ref": `["first key was \"goal\", not \"type\"" "forget needs memory refs such as M3, got [\"#2\"]"]`,
		"open bad":       `["first key was \"goal\", not \"type\"" "open without a web address"]`,
		"panel no goal":  `["first key was \"goal\", not \"type\"" "missing summary" "panel without goal" "panel takes at most one whole panel ref such as P2, got [\"P1.2\"]"]`,
		"reply mixed":    `["first key was \"goal\", not \"type\"" "goal set on reply" "synonyms set on reply" "finalAction or mode set on reply" "values set on reply" "answerAfter set on reply" "reply without text" "refs set on reply" "url set on reply"]`,
		"task missing":   `["first key was \"goal\", not \"type\"" "background_task without task"]`,
		"unknown":        `["unknown type \"dance\"" "first key was \"goal\", not \"type\"" "missing summary"]`,
	}
	for name, c := range validationCases() {
		if got := fmt.Sprintf("%q", validateTurnCompletion(c, "goal")); got != want[name] {
			t.Errorf("%s:\n got %s\nwant %s", name, got, want[name])
		}
	}
}
