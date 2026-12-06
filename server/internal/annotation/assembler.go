package annotation

import (
	"fmt"
	"math"
	"strings"

	"server-bui/internal/models"
)

const (
	maxAnnotations = 12
	maxSketchMarks = 48
	maxLabelRunes  = 40
	modelSpace     = 1000
)

var primitives = map[models.AnnotationPrimitive]bool{
	"box": true, "highlight": true, "underline": true, "arrow": true,
	"circle": true, "label": true, "strike": true, "bracket": true,
}

var geometryPrimitives = map[models.AnnotationPrimitive]bool{"line": true, "curve": true, "marker": true, "text": true}

const (
	minGeometryBoxPx   = 4
	minVisibleStrokePx = 9
	maxTone            = 5
)

var emphases = map[models.AnnotationEmphasis]bool{"primary": true, "secondary": true, "muted": true}

type rawAnnotation struct {
	Type       models.AnnotationPrimitive  `json:"type"`
	Box        []float64                   `json:"box"`
	Points     [][]float64                 `json:"points"`
	Dashed     bool                        `json:"dashed"`
	Arrow      bool                        `json:"arrow"`
	Space      models.AnnotationSpace      `json:"space"`
	Confidence models.AnnotationConfidence `json:"confidence"`
	Role       models.AnnotationRole       `json:"role"`
	Fill       bool                        `json:"fill"`
	Tone       int                         `json:"tone"`
	Text       string                      `json:"text"`
	Emphasis   models.AnnotationEmphasis   `json:"emphasis"`
}

type Report struct {
	Received int
	Dropped  []string
}

type Assembler struct {
	width, height int
	steps         int
	kept          int
	sketchKept    int
	ids           int
	Report        Report
}

func newAssembler(imageWidth, imageHeight int) *Assembler {
	return &Assembler{width: imageWidth, height: imageHeight}
}

func (a *Assembler) Steps() int {
	return a.steps
}

func (a *Assembler) AddStep(say string, marks []rawAnnotation) models.AnnotateStep {
	index := a.steps
	a.steps++
	step := models.AnnotateStep{Index: index, Text: strings.TrimSpace(say), Annotations: []models.Annotation{}}
	a.Report.Received += len(marks)
	for i, mark := range marks {
		sketch := mark.Space == "sketch"
		if (!sketch && a.kept >= maxAnnotations) || (sketch && a.sketchKept >= maxSketchMarks) {
			a.Report.Dropped = append(a.Report.Dropped, fmt.Sprintf("s%d #%d %s: over cap", index, i, mark.Type))
			continue
		}
		out, reason := repair(mark, a.width, a.height, index)
		if reason != "" {
			a.Report.Dropped = append(a.Report.Dropped, fmt.Sprintf("s%d #%d %s: %s", index, i, mark.Type, reason))
			continue
		}
		if sketch {
			a.sketchKept++
		} else {
			a.kept++
		}
		a.ids++
		out.ID = fmt.Sprintf("a%d", a.ids)
		step.Annotations = append(step.Annotations, out)
	}
	return step
}

func (a *Assembler) Drop(reason string) {
	a.Report.Dropped = append(a.Report.Dropped, reason)
}

func repairGeometry(a rawAnnotation, imageWidth, imageHeight, cue int) (models.Annotation, string) {
	w, h := float64(imageWidth), float64(imageHeight)
	if len(a.Points) == 0 {
		return models.Annotation{}, "no points"
	}
	points := make([]models.AnnotationPoint, 0, len(a.Points))
	minX, minY, maxX, maxY := math.Inf(1), math.Inf(1), math.Inf(-1), math.Inf(-1)
	for _, p := range a.Points {
		if len(p) != 2 || math.IsNaN(p[0]) || math.IsNaN(p[1]) || math.IsInf(p[0], 0) || math.IsInf(p[1], 0) {
			return models.Annotation{}, "invalid point"
		}
		x, y := clamp(p[0], 0, w), clamp(p[1], 0, h)
		minX, minY, maxX, maxY = math.Min(minX, x), math.Min(minY, y), math.Max(maxX, x), math.Max(maxY, y)
		points = append(points, models.AnnotationPoint{X: x / w * modelSpace, Y: y / h * modelSpace})
	}
	if (a.Type == "line" || a.Type == "curve") && math.Hypot(maxX-minX, maxY-minY) < minVisibleStrokePx {
		if len(a.Points) != 2 {
			return models.Annotation{}, "too short"
		}
		sx, sy := clamp(a.Points[0][0], 0, w), clamp(a.Points[0][1], 0, h)
		ex, ey := clamp(a.Points[1][0], 0, w), clamp(a.Points[1][1], 0, h)
		length := math.Hypot(ex-sx, ey-sy)
		if length == 0 {
			return models.Annotation{}, "too short"
		}
		ex, ey = clamp(sx+(ex-sx)/length*minVisibleStrokePx, 0, w), clamp(sy+(ey-sy)/length*minVisibleStrokePx, 0, h)
		points[1] = models.AnnotationPoint{X: ex / w * modelSpace, Y: ey / h * modelSpace}
		minX, minY, maxX, maxY = math.Min(sx, ex), math.Min(sy, ey), math.Max(sx, ex), math.Max(sy, ey)
	}
	if maxX-minX < minGeometryBoxPx {
		minX, maxX = minX-minGeometryBoxPx/2, maxX+minGeometryBoxPx/2
	}
	if maxY-minY < minGeometryBoxPx {
		minY, maxY = minY-minGeometryBoxPx/2, maxY+minGeometryBoxPx/2
	}

	text := strings.TrimSpace(a.Text)
	if a.Type == "text" && text == "" {
		return models.Annotation{}, "text without text"
	}
	if runes := []rune(text); len(runes) > maxLabelRunes {
		text = strings.TrimSpace(string(runes[:maxLabelRunes]))
	}
	if a.Type != "text" {
		text = ""
	}
	emphasis := a.Emphasis
	if !emphases[emphasis] {
		emphasis = "secondary"
	}

	return models.Annotation{
		Type: a.Type,
		Target: models.AnnotationTarget{Box: models.AnnotationBox{
			X: minX / w * modelSpace,
			Y: minY / h * modelSpace,
			W: (maxX - minX) / w * modelSpace,
			H: (maxY - minY) / h * modelSpace,
		}},
		Points:     points,
		Dashed:     a.Dashed && (a.Type == "line" || a.Type == "curve"),
		Arrow:      a.Arrow && (a.Type == "line" || a.Type == "curve"),
		Space:      a.Space,
		Confidence: a.Confidence,
		Role:       a.Role,
		Fill:       a.Fill && (a.Type == "line" || a.Type == "curve"),
		Tone:       max(0, min(a.Tone, maxTone)),
		Text:       text,
		Emphasis:   emphasis,
		Cue:        cue,
	}, ""
}

func repair(a rawAnnotation, imageWidth, imageHeight, cue int) (models.Annotation, string) {
	if geometryPrimitives[a.Type] {
		return repairGeometry(a, imageWidth, imageHeight, cue)
	}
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
	if runes := []rune(text); len(runes) > maxLabelRunes {
		text = strings.TrimSpace(string(runes[:maxLabelRunes]))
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
			X: x1 / w * modelSpace,
			Y: y1 / h * modelSpace,
			W: (x2 - x1) / w * modelSpace,
			H: (y2 - y1) / h * modelSpace,
		}},
		Text:     text,
		Emphasis: emphasis,
		Cue:      cue,
	}, ""
}

func clamp(v, lo, hi float64) float64 {
	return math.Max(lo, math.Min(hi, v))
}
