package annotation

import (
	"encoding/json"
	"errors"
	"fmt"
	"math"
	"strings"

	"server-bui/internal/models"
	"server-bui/pkg/jsonutil"
)

const (
	MaxAnnotations = 12
	MaxLabelRunes  = 40
	ModelSpace     = 1000
)

var ErrNoNarration = errors.New("annotation: model returned no narration")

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

type rawStep struct {
	Say   string          `json:"say"`
	Marks []rawAnnotation `json:"marks"`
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

func (a *Assembler) Step(raw []byte) (Step, error) {
	var parsed rawStep
	if err := json.Unmarshal(raw, &parsed); err != nil {
		if err := json.Unmarshal(jsonutil.RepairUnescapedQuotes(raw), &parsed); err != nil {
			return Step{}, fmt.Errorf("annotation: decoding step: %w", err)
		}
	}

	index := a.steps
	a.steps++
	step := Step{Index: index, Text: strings.TrimSpace(parsed.Say), Annotations: []models.Annotation{}}
	a.Report.Received += len(parsed.Marks)
	for i, mark := range parsed.Marks {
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
	return step, nil
}

func Parse(raw []byte, imageWidth, imageHeight int) (models.AnnotateResult, Report, error) {
	var parsed struct {
		Steps []json.RawMessage `json:"steps"`
	}
	if err := json.Unmarshal(raw, &parsed); err != nil {
		return models.AnnotateResult{}, Report{}, fmt.Errorf("annotation: decoding model output: %w", err)
	}

	assembler := NewAssembler(imageWidth, imageHeight)
	result := models.AnnotateResult{Narration: []string{}, Annotations: []models.Annotation{}}
	for _, rawStep := range parsed.Steps {
		step, err := assembler.Step(rawStep)
		if err != nil {
			return models.AnnotateResult{}, assembler.Report, err
		}
		result.Narration = append(result.Narration, step.Text)
		result.Annotations = append(result.Annotations, step.Annotations...)
	}
	if len(result.Narration) == 0 {
		return models.AnnotateResult{}, assembler.Report, ErrNoNarration
	}
	return result, assembler.Report, nil
}

func repair(a rawAnnotation, imageWidth, imageHeight, cue int) (models.Annotation, string) {
	if !primitives[a.Type] {
		return models.Annotation{}, "unknown type"
	}
	if len(a.Box) != 4 {
		return models.Annotation{}, "box needs 4 numbers"
	}
	for _, v := range a.Box {
		if math.IsNaN(v) || math.IsInf(v, 0) {
			return models.Annotation{}, "non finite coordinate"
		}
	}

	w, h := float64(imageWidth), float64(imageHeight)
	x1, y1 := clamp(a.Box[0], 0, w), clamp(a.Box[1], 0, h)
	x2, y2 := clamp(a.Box[2], 0, w), clamp(a.Box[3], 0, h)
	if x2 <= x1 || y2 <= y1 {
		return models.Annotation{}, "zero or inverted extent"
	}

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
