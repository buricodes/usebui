package controller

import (
	"testing"

	"server-bui/internal/models"
)

func TestKeepAskedFields(t *testing.T) {
	fields := []models.FillPlanField{
		{Ref: "#1", Label: "Name"},
		{Ref: "#2", Label: "Country", Options: []string{"India", "United Kingdom"}},
		{Ref: "#3", Label: "Notes"},
	}
	fills := []models.FillPlanEntry{
		{Ref: "#1", Value: " Aman "},
		{Ref: "#1", Value: "Again"},
		{Ref: "#2", Value: "UK"},
		{Ref: "#3", Value: "NONE"},
		{Ref: "#9", Value: "Not asked"},
	}
	kept := keepAskedFields(fills, fields)
	if len(kept) != 1 || kept[0] != (models.FillPlanEntry{Ref: "#1", Value: "Aman"}) {
		t.Fatalf("kept %+v, want only the name", kept)
	}
}

func TestKeepAskedFieldsTakesAnExactOption(t *testing.T) {
	fields := []models.FillPlanField{{Ref: "#2", Options: []string{"India", "United Kingdom"}}}
	kept := keepAskedFields([]models.FillPlanEntry{{Ref: "#2", Value: "United Kingdom"}}, fields)
	if len(kept) != 1 {
		t.Fatalf("kept %+v, want the option", kept)
	}
}

func TestUsableStepsFallsBackToTheGoal(t *testing.T) {
	blank := models.PlannedTaskSteps{Results: 2, Steps: []string{" ", ""}}
	if got := usableSteps(blank, "Open settings"); len(got) != 1 || got[0] != "Open settings" {
		t.Fatalf("got %v, want the goal", got)
	}
	single := models.PlannedTaskSteps{Results: 1, Steps: []string{"fill section 1", "fill section 2"}}
	if got := usableSteps(single, "Fill the referral"); len(got) != 1 || got[0] != "Fill the referral" {
		t.Fatalf("got %v, want the goal for a single result", got)
	}
	long := models.PlannedTaskSteps{Results: 7, Steps: []string{"a", "b", "c", "d", "e", "f", "g"}}
	if got := usableSteps(long, "goal"); len(got) != maxTaskSteps {
		t.Fatalf("kept %d steps, want %d", len(got), maxTaskSteps)
	}
}
