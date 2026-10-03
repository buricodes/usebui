package models

type DiscoverHeading struct {
	ID    string `json:"id"`
	Text  string `json:"text"`
	Level int    `json:"level"`
}

type DiscoverLink struct {
	ID          string   `json:"id"`
	Label       string   `json:"label"`
	Href        string   `json:"href"`
	Landmark    Landmark `json:"landmark"`
	Path        string   `json:"path,omitempty"`
	Description string   `json:"description,omitempty"`
}

type DiscoverPage struct {
	URL      string            `json:"url"`
	Title    string            `json:"title"`
	Headings []DiscoverHeading `json:"headings"`
	Text     string            `json:"text"`
	Links    []DiscoverLink    `json:"links"`
}

type DiscoverStepRequest struct {
	Goal     string       `json:"goal" binding:"required"`
	Synonyms []string     `json:"synonyms,omitempty"`
	Page     DiscoverPage `json:"page"`
}

type DiscoverStepResult struct {
	IsTarget           float64            `json:"isTarget"`
	DeadEnd            float64            `json:"deadEnd"`
	IsRecordPage       float64            `json:"isRecordPage"`
	Section            string             `json:"section,omitempty"`
	SectionProbability float64            `json:"sectionProbability"`
	LinkProbabilities  map[string]float64 `json:"linkProbabilities"`
	NoneProbability    float64            `json:"noneProbability"`
	LatencyMs          int64              `json:"latencyMs"`
	CostUSD            float64            `json:"costUsd"`
	InputTokens        int                `json:"inputTokens"`
}
