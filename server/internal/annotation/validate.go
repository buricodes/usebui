package annotation

import (
	"fmt"
	"math"
	"strings"

	"server-bui/internal/models"
)

const (
	MaxAnnotations = 12
	MaxLabelRunes  = 40
	ModelSpace     = 1000
)

var primitives = map[string]bool{
	"box": true, "highlight": true, "underline": true, "arrow": true,
	"circle": true, "label": true, "strike": true, "bracket": true,
}

var emphases = map[string]bool{"primary": true, "secondary": true, "muted": true}

type rawAnnotation struct {
	Type     string    `json:"type"`
	Box      []float64 `json:"box"`
	Text     string    `json:"text"`
	Emphasis string    `json:"emphasis"`
}

type Report struct {
	Received int
	Dropped  []string
}

type Step struct {
	Index       int                 `json:"index"`
	Text        string              `json:"text"`
	Annotations []models.Annotation `json:"annotations"`
}

type Assembler struct {
	width, height int
	steps         int
	kept          int
	Report        Report
}

func NewAssembler(imageWidth, imageHeight int) *Assembler {
	return &Assembler{width: imageWidth, height: imageHeight}
}

func (a *Assembler) Steps() int {
	return a.steps
}

func (a *Assembler) AddStep(say string, marks []rawAnnotation) Step {
	index := a.steps
	a.steps++
	step := Step{Index: index, Text: strings.TrimSpace(say), Annotations: []models.Annotation{}}
	a.Report.Received += len(marks)
	for i, mark := range marks {
		if a.kept >= MaxAnnotations {
			a.Report.Dropped = append(a.Report.Dropped, fmt.Sprintf("s%d #%d %s: over cap", index, i, mark.Type))
			continue
		}
		out, reason := repair(mark, a.width, a.height, index)
		if reason != "" {
			a.Report.Dropped = append(a.Report.Dropped, fmt.Sprintf("s%d #%d %s: %s", index, i, mark.Type, reason))
			continue
		}
		a.kept++
		out.ID = fmt.Sprintf("a%d", a.kept)
		step.Annotations = append(step.Annotations, out)
	}
	return step
}

func (a *Assembler) Drop(reason string) {
	a.Report.Dropped = append(a.Report.Dropped, reason)
}

func repair(a rawAnnotation, imageWidth, imageHeight, cue int) (models.Annotation, string) {
	if !primitives[a.Type] {
		return models.Annotation{}, "unknown type"
	}
	box, ok := cleanBox(a.Box, imageWidth, imageHeight)
	if !ok {
		return models.Annotation{}, "invalid box"
	}
	w, h := float64(imageWidth), float64(imageHeight)
	x1, y1, x2, y2 := box[0], box[1], box[2], box[3]

	text := strings.TrimSpace(a.Text)
	if a.Type == "label" && text == "" {
		return models.Annotation{}, "label without text"
	}
	if runes := []rune(text); len(runes) > MaxLabelRunes {
		text = strings.TrimSpace(string(runes[:MaxLabelRunes]))
	}
	if a.Type != "label" {
		text = ""
	}

	emphasis := a.Emphasis
	if !emphases[emphasis] {
		emphasis = "secondary"
	}

	return models.Annotation{
		Type: a.Type,
		Target: models.AnnotationTarget{Box: models.AnnotationBox{
			X: x1 / w * ModelSpace,
			Y: y1 / h * ModelSpace,
			W: (x2 - x1) / w * ModelSpace,
			H: (y2 - y1) / h * ModelSpace,
		}},
		Text:     text,
		Emphasis: emphasis,
		Cue:      cue,
	}, ""
}

func clamp(v, lo, hi float64) float64 {
	return math.Max(lo, math.Min(hi, v))
}
