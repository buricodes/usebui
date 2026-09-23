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

type Annotation struct {
	ID       string           `json:"id"`
	Type     string           `json:"type"`
	Target   AnnotationTarget `json:"target"`
	Text     string           `json:"text,omitempty"`
	Emphasis string           `json:"emphasis"`
	Cue      int              `json:"cue"`
}

type AnnotateResult struct {
	Narration   []string     `json:"narration"`
	Annotations []Annotation `json:"annotations"`
}
