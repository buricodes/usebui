package models

import "encoding/json"

type PanelPayload struct {
	Goal           string             `json:"goal"`
	Page           PageRead           `json:"page"`
	HistorySummary string             `json:"historySummary,omitempty"`
	RecentTurns    []ConversationTurn `json:"recentTurns,omitempty"`
	Journey        []JourneyPage      `json:"journey,omitempty"`
	Linked         []ResearchedPage   `json:"linked,omitempty"`
	Previous       string             `json:"previous,omitempty"`
}

type PanelCitation struct {
	ID    string `json:"id"`
	Title string `json:"title"`
	URL   string `json:"url"`
	Site  string `json:"site"`
	Icon  string `json:"icon,omitempty"`
}

type PanelPartEvent struct {
	Index     int             `json:"index"`
	Part      json.RawMessage `json:"part"`
	Citations []PanelCitation `json:"citations,omitempty"`
}

type PanelStartEvent struct {
	Index int           `json:"index"`
	Kind  PanelPartKind `json:"kind"`
}

type PanelActivityEvent struct {
	Text string `json:"text"`
}

type PanelReadEvent struct {
	Pages []PanelCitation `json:"pages"`
}

type PanelWebEvent struct {
	Pages []PanelCitation `json:"pages"`
}

type PanelDoneEvent struct {
	Parts   int `json:"parts"`
	Dropped int `json:"dropped"`
}

type HeadingPart struct {
	Kind PanelPartKind `json:"kind" tstype:"typeof PanelPartKindHeading"`
	Text string        `json:"text"`
}

type ParagraphPart struct {
	Kind PanelPartKind `json:"kind" tstype:"typeof PanelPartKindParagraph"`
	Text string        `json:"text"`
	Lead bool          `json:"lead,omitempty"`
}

type ListPart struct {
	Kind    PanelPartKind `json:"kind" tstype:"typeof PanelPartKindList"`
	Items   []string      `json:"items"`
	Ordered bool          `json:"ordered,omitempty"`
}

type PanelPoint struct {
	Label string `json:"label"`
	Text  string `json:"text"`
}

type PointsPart struct {
	Kind  PanelPartKind `json:"kind" tstype:"typeof PanelPartKindPoints"`
	Items []PanelPoint  `json:"items"`
}

type PanelItem struct {
	Title  string         `json:"title"`
	Text   string         `json:"text,omitempty"`
	Image  string         `json:"image,omitempty"`
	Chip   string         `json:"chip,omitempty"`
	Facts  []MetricFigure `json:"facts,omitempty"`
	Values []string       `json:"values,omitempty" tstype:"-"`
	URL    string         `json:"url,omitempty"`
}

type ItemsPart struct {
	Kind  PanelPartKind `json:"kind" tstype:"typeof PanelPartKindItems"`
	Facts []string      `json:"facts,omitempty" tstype:"-"`
	Items []PanelItem   `json:"items"`
}

type PanelImage struct {
	Src     string `json:"src"`
	Caption string `json:"caption,omitempty"`
	URL     string `json:"url,omitempty"`
}

type GalleryPart struct {
	Kind   PanelPartKind `json:"kind" tstype:"typeof PanelPartKindGallery"`
	Images []PanelImage  `json:"images"`
}

type TableFilter struct {
	Column string        `json:"column"`
	Op     TableFilterOp `json:"op"`
	Value  string        `json:"value"`
}

type TableQuery struct {
	Table      string        `json:"table"`
	Columns    []string      `json:"columns,omitempty"`
	Where      []TableFilter `json:"where,omitempty"`
	SortBy     string        `json:"sortBy,omitempty"`
	Descending bool          `json:"descending,omitempty"`
	Limit      int           `json:"limit,omitempty"`
}

type TablePart struct {
	Kind    PanelPartKind `json:"kind" tstype:"typeof PanelPartKindTable"`
	Caption string        `json:"caption,omitempty"`
	Columns []string      `json:"columns"`
	Rows    [][]string    `json:"rows"`
	From    *TableQuery   `json:"from,omitempty" tstype:"-"`
}

type ChartSeries struct {
	Name   string    `json:"name"`
	Values []float64 `json:"values"`
}

type ChartPart struct {
	Kind   PanelPartKind `json:"kind" tstype:"typeof PanelPartKindChart"`
	Chart  ChartKind     `json:"chart"`
	Title  string        `json:"title"`
	Labels []string      `json:"labels"`
	Series []ChartSeries `json:"series"`
	Unit   string        `json:"unit,omitempty"`
	XAxis  string        `json:"xAxis,omitempty"`
	YAxis  string        `json:"yAxis,omitempty"`
	From   *TableQuery   `json:"from,omitempty" tstype:"-"`
}

type MetricFigure struct {
	Label string `json:"label"`
	Value string `json:"value"`
}

type MetricPart struct {
	Kind            PanelPartKind  `json:"kind" tstype:"typeof PanelPartKindMetric"`
	Label           string         `json:"label"`
	Value           string         `json:"value"`
	Unit            string         `json:"unit,omitempty"`
	Badge           string         `json:"badge,omitempty"`
	ProgressPercent *float64       `json:"progressPercent,omitempty"`
	Caption         []string       `json:"caption,omitempty"`
	Breakdown       []MetricFigure `json:"breakdown,omitempty"`
	Sparkline       []float64      `json:"sparkline,omitempty"`
	Note            string         `json:"note,omitempty"`
}

type PanelStep struct {
	Name   string     `json:"name"`
	Status StepStatus `json:"status"`
	Note   string     `json:"note,omitempty"`
}

type StepsPart struct {
	Kind  PanelPartKind `json:"kind" tstype:"typeof PanelPartKindSteps"`
	Title string        `json:"title,omitempty"`
	Items []PanelStep   `json:"items"`
}

type CalloutPart struct {
	Kind PanelPartKind `json:"kind" tstype:"typeof PanelPartKindCallout"`
	Tone CalloutTone   `json:"tone"`
	Text string        `json:"text"`
}

type ChoicesPart struct {
	Kind     PanelPartKind `json:"kind" tstype:"typeof PanelPartKindChoices"`
	Question string        `json:"question"`
	Options  []string      `json:"options"`
	Multiple bool          `json:"multiple,omitempty"`
}

type SuggestionsPart struct {
	Kind  PanelPartKind `json:"kind" tstype:"typeof PanelPartKindSuggestions"`
	Items []string      `json:"items"`
}
