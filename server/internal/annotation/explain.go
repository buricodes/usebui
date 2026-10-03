package annotation

import (
	"context"
	"encoding/json"
	"fmt"
	"math"
	"strings"

	"server-bui/internal/models"
	"server-bui/internal/prompt"
	"server-bui/internal/service/ai"
)

type explainRun struct {
	svc       *ai.AnnotateService
	in        PipelineInput
	assembler *Assembler
	catalog   *catalogRun
	regions   []region
	byID      map[string]region
	frameList []*Frame
	frames    map[string]*Frame
	sketches  map[string]*Frame
	anchorInk *inkMap
	backdrop  *rawAnnotation
}

func newExplainRun(svc *ai.AnnotateService, in PipelineInput, assembler *Assembler, catalog *catalogRun, regions []region, frames []*Frame) *explainRun {
	e := &explainRun{
		svc:       svc,
		in:        in,
		assembler: assembler,
		catalog:   catalog,
		regions:   regions,
		frameList: frames,
		byID:      make(map[string]region, len(regions)),
		frames:    make(map[string]*Frame, len(frames)),
		sketches:  map[string]*Frame{},
	}
	for _, f := range frames {
		e.frames[f.ID] = f
	}
	for _, r := range regions {
		e.byID[r.ID] = r
	}
	return e
}

func (e *explainRun) explain(ctx context.Context, said []string, emit func(models.AnnotateStep)) error {
	frameLines := make([]string, 0, len(e.frameList))
	for _, f := range e.frameList {
		frameLines = append(frameLines, f.Describe())
	}
	_, err := e.svc.Call(ctx, ai.AnnotateCall{
		Label:  "explainer",
		Think:  e.svc.ExplainerThinking(),
		Model:  e.svc.ExplainerModel(),
		System: prompt.AnnotateExplainerInstruction,
		Text:   prompt.ComposeAnnotateExplainerPrompt(e.in.Question, e.in.PageContext, strings.Join(said, " "), e.promptRegions(), frameLines),
	}, streamSteps(func(step explainerStep) {
		e.placeSketch(step.Sketch)
		marks := e.marksFor(step.Marks)
		if strings.TrimSpace(step.Say) == "" && len(marks) == 0 {
			return
		}
		added := e.assembler.AddStep(step.Say, marks)
		added.Keep = step.Keep
		emit(added)
	}))
	return err
}

func (e *explainRun) promptRegions() []prompt.AnnotateRegion {
	out := make([]prompt.AnnotateRegion, 0, len(e.regions))
	for _, r := range e.regions {
		detail := ""
		if ends := r.lineEnds(); ends != nil {
			detail = lineDirection(*ends)
		}
		out = append(out, prompt.AnnotateRegion{
			ID: r.ID, Label: r.Label, Kind: r.Kind, Detail: detail,
			W: int(r.Box[2] - r.Box[0]), H: int(r.Box[3] - r.Box[1]),
		})
	}
	return out
}

func (e *explainRun) boxFor(id string) []float64 {
	<-e.catalog.verifyDone
	if box, ok := e.catalog.corrections[id]; ok {
		return box
	}
	return e.byID[id].Box
}

func (e *explainRun) ink() *inkMap {
	if e.anchorInk == nil {
		e.anchorInk, _ = e.in.inkMap()
	}
	return e.anchorInk
}

func (e *explainRun) targetFor(id string) (relationTarget, bool) {
	r, ok := e.byID[id]
	if !ok {
		return relationTarget{}, false
	}
	box := e.boxFor(id)
	if r.lineEnds() == nil && math.Max(box[2]-box[0], box[3]-box[1]) <= smallAnchorPx {
		if ink := e.ink(); ink != nil {
			if snapped, ok := snapPoint(ink, box); ok && nearBox(snapped, box) {
				box = snapped
			}
		}
	}
	return relationTarget{box: [4]float64{box[0], box[1], box[2], box[3]}, ends: r.lineEnds()}, true
}

func (e *explainRun) allTargets() []relationTarget {
	targets := make([]relationTarget, 0, len(e.byID))
	for id := range e.byID {
		t, _ := e.targetFor(id)
		targets = append(targets, t)
	}
	return targets
}

func (e *explainRun) placeSketch(spec *sketchSpec) {
	if spec == nil || spec.ID == "" || e.sketches[spec.ID] != nil || len(e.sketches) >= maxSketchSpaces {
		return
	}
	ink := e.ink()
	var near *[4]float64
	if t, ok := e.targetFor(spec.Near); ok {
		near = &t.box
	}
	placement, ok := placeSketch(ink, *spec, near, float64(e.in.Width), float64(e.in.Height))
	if !ok {
		e.assembler.Drop("sketch: invalid ranges")
		return
	}
	frame := newSketchFrame(*spec, placement)
	e.sketches[spec.ID] = frame
	if points, ok := frame.Backdrop(); ok {
		e.backdrop = &rawAnnotation{Type: "line", Points: points, Space: "sketch", Role: "backdrop", Fill: true, Emphasis: "muted"}
	}
}

func (e *explainRun) marksFor(rawMarks []json.RawMessage) []rawAnnotation {
	marks := make([]rawAnnotation, 0, len(rawMarks)+1)
	if e.backdrop != nil {
		marks = append(marks, *e.backdrop)
		e.backdrop = nil
	}
	for _, rawMark := range rawMarks {
		var m explainerMark
		if err := json.Unmarshal(rawMark, &m); err != nil {
			e.assembler.Drop("malformed mark: " + err.Error())
			continue
		}
		for _, part := range expandSet(m) {
			marks = append(marks, e.markFor(part, rawMark)...)
		}
	}
	return marks
}

func (e *explainRun) markFor(m explainerMark, rawMark json.RawMessage) []rawAnnotation {
	relation := relationMark{
		From: m.From, To: m.To, Through: m.Through, Parallel: m.Parallel,
		Perpendicular: m.Perpendicular, At: m.At, Between: m.Between, Offset: m.Offset,
		Along: m.Along, Edge: m.Edge,
	}
	geometry := geometryPrimitives[models.AnnotationPrimitive(m.Type)]
	switch {
	case m.Frame != "":
		return e.framedMark(m)
	case m.Type == "shape" || (m.Type == "curve" && len(m.Via) > 0):
		return e.freehandMark(m)
	case m.Type == "sequence":
		return e.sequenceMark(m, rawMark)
	case geometry && !relation.empty():
		return e.relationMark(m, relation)
	case geometry:
		e.assembler.Drop(fmt.Sprintf("%s: needs a frame or a relation", m.Type))
		return nil
	}
	if _, ok := e.byID[m.Region]; !ok {
		e.assembler.Drop(fmt.Sprintf("%s: unknown region %q", m.Type, m.Region))
		return nil
	}
	return []rawAnnotation{{Type: models.AnnotationPrimitive(m.Type), Box: e.boxFor(m.Region), Text: m.Text, Emphasis: m.Emphasis}}
}

func (e *explainRun) framedMark(m explainerMark) []rawAnnotation {
	frame, ok := e.frames[m.Frame]
	if !ok {
		frame, ok = e.sketches[m.Frame]
	}
	if !ok {
		e.assembler.Drop(fmt.Sprintf("%s: unknown frame %q", m.Type, m.Frame))
		return nil
	}
	if m.Trend {
		trend, ok := frame.TrendPoints()
		if !ok {
			e.assembler.Drop(fmt.Sprintf("trend in %s: no fitted trend", m.Frame))
			return nil
		}
		m.Type, m.Points = "line", trend
	}
	if len(m.Fit) >= 2 {
		fitted, ok := fitLine(m.Fit)
		if !ok {
			e.assembler.Drop(fmt.Sprintf("fit in %s: points do not define a line", m.Frame))
			return nil
		}
		m.Type, m.Points = "line", fitted
	}
	var points [][]float64
	var reason string
	switch {
	case m.Type == "polygon":
		points, reason = frame.Polygon(m.Points)
		m.Type = "line"
	case m.Type == "circle" && len(m.Points) == 1 && m.Radius > 0:
		points, reason = frame.Circle(m.Points[0], m.Radius)
		m.Type = "curve"
	case m.Type == "circle" && len(m.Points) == 1:
		m.Type = "marker"
		points, reason = frame.Geometry(m.Type, m.Points)
	default:
		points, reason = frame.Geometry(m.Type, m.Points)
	}
	if reason != "" {
		e.assembler.Drop(fmt.Sprintf("%s in %s: %s", m.Type, m.Frame, reason))
		return nil
	}
	return []rawAnnotation{{Type: models.AnnotationPrimitive(m.Type), Points: points, Dashed: m.Dashed, Arrow: m.Arrow, Space: frame.Space(), Confidence: frame.Confidence(), Role: frameRole(m, frame), Fill: m.Fill, Tone: m.Tone, Text: m.Text, Emphasis: m.Emphasis}}
}

func (e *explainRun) freehandMark(m explainerMark) []rawAnnotation {
	if !e.svc.FreehandEnabled() {
		e.assembler.Drop("shape: freehand drawing is switched off")
		return nil
	}
	kind, points, reason := freehandGeometry(freehandMark{Shape: m.Shape, From: m.From, To: m.To, Around: m.Around, Via: m.Via}, e.targetFor, float64(e.in.Width), float64(e.in.Height))
	if reason != "" {
		e.assembler.Drop("shape: " + reason)
		return nil
	}
	return []rawAnnotation{{Type: kind, Points: points, Arrow: m.Arrow && kind == "curve" && m.Shape != "loop" && m.Shape != "spiral", Space: "freehand", Confidence: "low", Text: m.Text, Emphasis: m.Emphasis}}
}

func (e *explainRun) sequenceMark(m explainerMark, rawMark json.RawMessage) []rawAnnotation {
	marks, reason := sequenceMarks(m.Regions, m.Arrow || !hasArrowField(rawMark), e.targetFor, e.allTargets(), float64(e.in.Width), float64(e.in.Height))
	if reason != "" {
		e.assembler.Drop("sequence: " + reason)
		return nil
	}
	return marks
}

func (e *explainRun) relationMark(m explainerMark, relation relationMark) []rawAnnotation {
	points, reason := relationGeometry(m.Type, relation, e.targetFor, e.allTargets(), float64(e.in.Width), float64(e.in.Height))
	if reason != "" {
		e.assembler.Drop(fmt.Sprintf("%s relation: %s", m.Type, reason))
		return nil
	}
	return []rawAnnotation{{Type: models.AnnotationPrimitive(m.Type), Points: points, Dashed: m.Dashed, Arrow: m.Arrow, Space: "relation", Confidence: "medium", Role: dashedRole(m.Dashed), Text: m.Text, Emphasis: m.Emphasis}}
}
