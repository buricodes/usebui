package models

type AnnotationBox struct {
	X float64 `json:"x"`
	Y float64 `json:"y"`
	W float64 `json:"w"`
	H float64 `json:"h"`
}

type AnnotationTarget struct {
	Box AnnotationBox `json:"box"`
}

type AnnotationPoint struct {
	X float64 `json:"x"`
	Y float64 `json:"y"`
}

type Annotation struct {
	ID         string            `json:"id"`
	Type       string            `json:"type"`
	Target     AnnotationTarget  `json:"target"`
	Points     []AnnotationPoint `json:"points,omitempty"`
	Dashed     bool              `json:"dashed,omitempty"`
	Arrow      bool              `json:"arrow,omitempty"`
	Space      string            `json:"space,omitempty"`
	Confidence string            `json:"confidence,omitempty"`
	Role       string            `json:"role,omitempty"`
	Fill       bool              `json:"fill,omitempty"`
	Tone       int               `json:"tone,omitempty"`
	Text       string            `json:"text,omitempty"`
	Emphasis   string            `json:"emphasis"`
	Cue        int               `json:"cue"`
}
