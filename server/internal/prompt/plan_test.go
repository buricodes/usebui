package prompt

import (
	"testing"
	"time"

	"server-bui/internal/models"
)

func TestFormatPlan(t *testing.T) {
	resets := time.Date(2026, 11, 1, 0, 0, 0, 0, time.UTC)
	cases := []struct {
		name   string
		status models.PlanStatus
		want   string
	}{
		{"unknown", models.PlanStatus{}, ""},
		{"paid", models.PlanStatus{Plan: models.PlanNamePlus, Questions: 150, QuestionsLeft: 120, ResetsAt: resets},
			"The user's plan (§13): Plus, 120 of 150 questions left until 1 November.\n\n"},
		{"free", models.PlanStatus{Plan: models.PlanNameFree, Questions: 40, QuestionsLeft: 29, TodayLeft: 2, FullQualityLeft: 1, ResetsAt: resets},
			"The user's plan (§13): Free, 29 of 40 questions left until 1 November, 2 today; 1 full quality drawings or panels left.\n\n"},
		{"free, lighter model", models.PlanStatus{Plan: models.PlanNameFree, Questions: 40, QuestionsLeft: 9, TodayLeft: 9, ResetsAt: resets},
			"The user's plan (§13): Free, 9 of 40 questions left until 1 November, 9 today; no full quality drawings or panels left, so drawings and panels use a lighter model.\n\n"},
	}
	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			if got := FormatPlan(tc.status); got != tc.want {
				t.Fatalf("got %q\nwant %q", got, tc.want)
			}
		})
	}
}
