package ai

import (
	"strings"
	"testing"

	"server-bui/internal/models"
)

var navLabels = map[string]string{"#12": `button "Change status"`, "#13": `button "Move work item"`}

func TestNavigatorProblemChecksTheTarget(t *testing.T) {
	cases := []struct {
		next navigatorNext
		bad  bool
	}{
		{navigatorNext{Action: "click", Target: "#12"}, false},
		{navigatorNext{Action: "click", Target: "12"}, false},
		{navigatorNext{Action: "click", Target: "#99"}, true},
		{navigatorNext{Action: "press", Key: "Escape"}, false},
		{navigatorNext{Action: "press"}, true},
		{navigatorNext{Action: "done"}, false},
		{navigatorNext{Action: "cannot", Reason: "Needs a login."}, false},
	}
	for _, c := range cases {
		if got := navigatorProblem(c.next, navLabels) != ""; got != c.bad {
			t.Fatalf("%+v: problem %v, want %v", c.next, got, c.bad)
		}
	}
}

func TestMergeNavigatorStepOverridesJevPick(t *testing.T) {
	jev := models.DecideResult{Action: models.DecideActionClick, Target: "#13", GoalDone: 0.9, GoalProbability: 0.9, Blocker: "none", MultipleItems: 0.1}
	answer := navigatorAnswer{Memory: "Move work item only reorders.", Plan: []string{" Change status ", "", "In Progress"}, Next: navigatorNext{Action: "click", Target: "12", Reason: "Status sets the column."}}
	got := mergeNavigator(jev, answer, navLabels)
	if got.Source != models.DecideSourceNavigator || got.Target != "#12" || got.Action != models.DecideActionClick {
		t.Fatalf("merged %+v", got)
	}
	if got.GoalDone > navigatorStepGoalScore || got.GoalProbability > navigatorStepGoalScore {
		t.Fatalf("a step that still acts must not look finished: %+v", got)
	}
	if len(got.TargetRanking) != 1 || got.TargetRanking[0].Label != navLabels["#12"] {
		t.Fatalf("ranking %+v", got.TargetRanking)
	}
	if len(got.Plan) != 2 || got.Plan[0] != "Change status" || got.Blocker != "none" {
		t.Fatalf("plan %v blocker %q", got.Plan, got.Blocker)
	}
}

func TestMergeNavigatorCannotAndDone(t *testing.T) {
	jev := models.DecideResult{Action: models.DecideActionClick, Target: "#13", IsActionable: 0.9}
	cannot := mergeNavigator(jev, navigatorAnswer{Next: navigatorNext{Action: "cannot", Reason: "This needs you to sign in."}}, navLabels)
	if cannot.IsActionable != 0 || cannot.Target != "" || cannot.Note != "This needs you to sign in." {
		t.Fatalf("cannot %+v", cannot)
	}
	elsewhere := mergeNavigator(jev, navigatorAnswer{Next: navigatorNext{Action: "elsewhere", Reason: "Notification settings are under your profile."}}, navLabels)
	if !elsewhere.Elsewhere || elsewhere.IsActionable != 0 || cannot.Elsewhere {
		t.Fatalf("elsewhere %+v", elsewhere)
	}
	done := mergeNavigator(jev, navigatorAnswer{Next: navigatorNext{Action: "done"}}, navLabels)
	if done.Action != models.DecideActionDone || done.GoalDone != 1 {
		t.Fatalf("done %+v", done)
	}
}

func TestJevPathKeepsTheLastStepsShort(t *testing.T) {
	if jevPath(nil) != "" || jevPath([]string{" "}) != "" {
		t.Fatal("no steps should add nothing")
	}
	steps := []string{"1", "2", "3", "4", "5", "6", "clicked \"Change status\""}
	path := jevPath(steps)
	if strings.Contains(path, "- 1\n") || !strings.HasSuffix(path, "- clicked \"Change status\"") {
		t.Fatalf("path %q", path)
	}
	long := jevPath([]string{strings.Repeat("é", 200)})
	if !strings.HasSuffix(long, "…") || len([]rune(long)) > 300 {
		t.Fatalf("long step not trimmed: %d runes", len([]rune(long)))
	}
}

func TestNavigatorKeepsOnlyAGeneralRecipeWhenDone(t *testing.T) {
	recipe := models.SiteRecipe{Task: " move a work item to another status ", Steps: []string{"More actions menu", "", "Change status"}}
	done := mergeNavigator(models.DecideResult{}, navigatorAnswer{Recipe: recipe, RecipeUsed: "move a work item", Next: navigatorNext{Action: "done"}}, navLabels)
	if done.Recipe == nil || done.Recipe.Task != "move a work item to another status" || len(done.Recipe.Steps) != 2 || done.RecipeUsed != "move a work item" {
		t.Fatalf("done %+v", done.Recipe)
	}
	step := mergeNavigator(models.DecideResult{}, navigatorAnswer{Recipe: recipe, Next: navigatorNext{Action: "click", Target: "#12"}}, navLabels)
	if step.Recipe != nil {
		t.Fatal("a recipe is only kept when the task is done")
	}
	for _, personal := range []models.SiteRecipe{
		{Task: "move AB-12345", Steps: []string{"Change status"}},
		{Task: "reply to a message", Steps: []string{"Reply to sam@example.com"}},
		{Task: "open settings", Steps: nil},
	} {
		if keptRecipe(personal) != nil {
			t.Fatalf("kept %+v", personal)
		}
	}
}

func TestNavigatorNotesFitTheNextRequest(t *testing.T) {
	long := strings.Repeat("ü", 2000)
	merged := mergeNavigator(models.DecideResult{}, navigatorAnswer{
		Memory: long,
		Plan:   []string{long},
		Next:   navigatorNext{Action: "scroll"},
	}, map[string]string{})
	if got := len([]rune(merged.Memory)); got != maxMemoryChars {
		t.Fatalf("memory kept %d characters, want %d", got, maxMemoryChars)
	}
	if got := len([]rune(merged.Plan[0])); got != maxPlanStepChars {
		t.Fatalf("plan step kept %d characters, want %d", got, maxPlanStepChars)
	}
}
