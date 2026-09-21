package models

type DecideRequest struct {
	Context         BrowserContext   `json:"context"`
	UserRequest     string           `json:"userRequest"`
	Plan            []string         `json:"plan,omitempty"`
	LastInteraction *LastInteraction `json:"lastInteraction,omitempty"`
}

type DecideResult struct {
	IsActionable     float64 `json:"isActionable"`
	Action           string  `json:"action"`
	Target           string  `json:"target,omitempty"`
	Confidence       float64 `json:"confidence"`
	GoalProbability  float64 `json:"goalProbability"`
	StuckProbability float64 `json:"stuckProbability"`
}
