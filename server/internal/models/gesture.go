package models

type GestureRect struct {
	Left   float64 `json:"left"`
	Top    float64 `json:"top"`
	Width  float64 `json:"width"`
	Height float64 `json:"height"`
}

type GestureStyle struct {
	Color           string `json:"color"`
	BackgroundColor string `json:"backgroundColor"`
	FontSize        string `json:"fontSize"`
	Display         string `json:"display"`
	Visibility      string `json:"visibility"`
}

type GestureCandidate struct {
	Score float64      `json:"score"`
	Tag   string       `json:"tag"`
	Role  string       `json:"role,omitempty"`
	Text  string       `json:"text,omitempty"`
	Value string       `json:"value,omitempty"`
	URL   string       `json:"url,omitempty"`
	Rect  GestureRect  `json:"rect"`
	Style GestureStyle `json:"style"`
}

type Gesture struct {
	Kind        GestureKind        `json:"kind"`
	Surface     GestureSurface     `json:"surface"`
	CircledText string             `json:"circledText,omitempty"`
	VideoTime   *float64           `json:"videoTime,omitempty"`
	Candidates  []GestureCandidate `json:"candidates"`
	CloseUp     string             `json:"closeUp,omitempty"`
	Overview    string             `json:"overview,omitempty"`
}

func (g Gesture) HasPictures() bool {
	return g.CloseUp != "" && g.Overview != ""
}

func GesturesOf(payload TurnPayload) []Gesture {
	if len(payload.Gestures) > 0 || len(payload.GestureCandidates) == 0 {
		return payload.Gestures
	}
	return []Gesture{{Candidates: payload.GestureCandidates}}
}
