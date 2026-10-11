package models

import "time"

type PlanStatus struct {
	Plan            PlanName  `json:"plan"`
	Questions       int       `json:"questions"`
	QuestionsLeft   int       `json:"questionsLeft"`
	TodayLeft       int       `json:"todayLeft,omitempty"`
	FullQualityLeft int       `json:"fullQualityLeft,omitempty"`
	ResetsAt        time.Time `json:"resetsAt" tstype:"string"`
}

func (s PlanStatus) Paid() bool {
	return s.Plan != PlanNameFree
}

func (s PlanStatus) Exhausted() bool {
	return s.QuestionsLeft <= 0 || (!s.Paid() && s.TodayLeft <= 0)
}
