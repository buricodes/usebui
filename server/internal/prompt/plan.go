package prompt

import (
	"fmt"
	"strings"

	"server-bui/internal/models"
)

func FormatPlan(status models.PlanStatus) string {
	if status.Plan == "" {
		return ""
	}
	name := strings.ToUpper(string(status.Plan[:1])) + string(status.Plan[1:])
	line := fmt.Sprintf("The user's plan (§13): %s, %d of %d questions left until %s",
		name, status.QuestionsLeft, status.Questions, status.ResetsAt.Format("2 January"))
	if status.Paid() {
		return line + ".\n\n"
	}
	full := "no full quality drawings or panels left, so drawings and panels use a lighter model"
	if status.FullQualityLeft > 0 {
		full = fmt.Sprintf("%d full quality drawings or panels left", status.FullQualityLeft)
	}
	return fmt.Sprintf("%s, %d today; %s.\n\n", line, status.TodayLeft, full)
}
