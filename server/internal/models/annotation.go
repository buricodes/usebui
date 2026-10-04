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
	ID         string               `json:"id"`
	Type       AnnotationPrimitive  `json:"type"`
	Target     AnnotationTarget     `json:"target"`
	Points     []AnnotationPoint    `json:"points,omitempty"`
	Dashed     bool                 `json:"dashed,omitempty"`
	Arrow      bool                 `json:"arrow,omitempty"`
	Space      AnnotationSpace      `json:"space,omitempty"`
	Confidence AnnotationConfidence `json:"confidence,omitempty"`
	Role       AnnotationRole       `json:"role,omitempty"`
	Fill       bool                 `json:"fill,omitempty"`
	Tone       int                  `json:"tone,omitempty"`
	Text       string               `json:"text,omitempty"`
	Emphasis   AnnotationEmphasis   `json:"emphasis"`
	Cue        int                  `json:"cue"`
}

type AnnotateStep struct {
	Index       int          `json:"index"`
	Text        string       `json:"text"`
	Annotations []Annotation `json:"annotations"`
	Keep        bool         `json:"keep,omitempty"`
}

type AnnotateStepEvent struct {
	AnnotateStep `tstype:",extends"`
	Mime         string `json:"mime,omitempty"`
	B64          string `json:"b64,omitempty"`
}

type AnnotateDoneEvent struct {
	Steps int `json:"steps"`
}

type AnnotatePayload struct {
	Question    string          `json:"question"`
	ImageWidth  int             `json:"imageWidth"`
	ImageHeight int             `json:"imageHeight"`
	Context     *BrowserContext `json:"context,omitempty"`
}
