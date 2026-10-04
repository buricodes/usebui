package models

type DecideRequest struct {
	Context         BrowserContext   `json:"context"`
	UserRequest     string           `json:"userRequest"`
	UserWords       string           `json:"userWords,omitempty"`
	LastInteraction *LastInteraction `json:"lastInteraction,omitempty"`
	FocusRefs       []string         `json:"focusRefs,omitempty"`
	SelectedRefs    []string         `json:"selectedRefs,omitempty"`
	TaskID          string           `json:"taskId,omitempty"`
}

type TraceRequest struct {
	TaskID string `json:"taskId" binding:"required"`
	Event  string `json:"event" binding:"required"`
	Text   string `json:"text"`
}

type RankedChoice struct {
	ID          string  `json:"id"`
	Label       string  `json:"label"`
	Probability float64 `json:"probability"`
}

type DecideResult struct {
	IsActionable        float64            `json:"isActionable"`
	Action              DecideAction       `json:"action"`
	Key                 PressKey           `json:"key,omitempty"`
	Target              string             `json:"target,omitempty"`
	Confidence          float64            `json:"confidence"`
	GoalProbability     float64            `json:"goalProbability"`
	StuckProbability    float64            `json:"stuckProbability"`
	ActionProbabilities map[string]float64 `json:"actionProbabilities,omitempty"`
	TargetConfidence    float64            `json:"targetConfidence"`
	TargetRanking       []RankedChoice     `json:"targetRanking,omitempty"`
	CandidateCount      int                `json:"candidateCount"`
	Focused             bool               `json:"focused"`
	GoalDone            float64            `json:"goalDone"`
	LastStepOk          float64            `json:"lastStepOk"`
	MultipleItems       float64            `json:"multipleItems"`
	ItemCount           string             `json:"itemCount,omitempty"`
	Stage               string             `json:"stage,omitempty"`
	Blocker             string             `json:"blocker,omitempty"`
	BlockerConfidence   float64            `json:"blockerConfidence"`
	Expected            string             `json:"expected,omitempty"`
	LatencyMs           int64              `json:"latencyMs"`
	CostUSD             float64            `json:"costUsd"`
	InputTokens         int                `json:"inputTokens"`
}

type FieldValueRequest struct {
	Goal        string            `json:"goal" binding:"required"`
	UserWords   string            `json:"userWords,omitempty"`
	FieldLabel  string            `json:"fieldLabel" binding:"required"`
	Placeholder string            `json:"placeholder,omitempty"`
	FieldKind   string            `json:"fieldKind,omitempty"`
	Values      map[string]string `json:"values,omitempty"`
	Options     []string          `json:"options,omitempty"`
	Range       *SliderRange      `json:"range,omitempty"`
}

type SliderRange struct {
	Min  float64 `json:"min"`
	Max  float64 `json:"max"`
	Now  float64 `json:"now"`
	Text string  `json:"text,omitempty"`
}

type FieldValueResponse struct {
	Value string `json:"value"`
}

type LocateRequest struct {
	Goal      string   `json:"goal" binding:"required"`
	UserWords string   `json:"userWords,omitempty"`
	Steps     []string `json:"steps,omitempty"`
	Image     string   `json:"image" binding:"required"`
	Width     int      `json:"width" binding:"required"`
	Height    int      `json:"height" binding:"required"`
}

type LocateResult struct {
	Found  bool         `json:"found"`
	X      int          `json:"x"`
	Y      int          `json:"y"`
	Action LocateAction `json:"action,omitempty"`
	Label  string       `json:"label,omitempty"`
}

func (r DecideResult) TargetMargin() (top, margin float64) {
	if len(r.TargetRanking) == 0 {
		return 0, 0
	}
	top = r.TargetRanking[0].Probability
	if len(r.TargetRanking) == 1 {
		return top, top
	}
	return top, top - r.TargetRanking[1].Probability
}
