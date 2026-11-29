package annotation

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"math"
	"sync"
	"time"

	"server-bui/global"
	"server-bui/internal/models"
	"server-bui/internal/prompt"
	"server-bui/internal/service/ai"
	"server-bui/pkg/jsonutil"
)

const (
	maxRegions        = 8
	lineEndsSlackFrac = 0.1
	smallAnchorPx     = 48.0
)

var errNoSteps = errors.New("annotation: no steps produced")

type PipelineInput struct {
	Question    string
	PageContext string
	Image       []byte
	MediaType   string
	Width       int
	Height      int
	inks        func() (*inkMap, bool)
}

func (in PipelineInput) inkMap() (*inkMap, bool) {
	if in.inks != nil {
		return in.inks()
	}
	return newInkMap(in.Image)
}

type PipelineStats struct {
	FirstStepMs    int64
	CatalogMs      int64
	Regions        int
	Corrections    int
	Frames         int
	FramesRejected []string
	FramesRepaired int
}

type region struct {
	ID    string      `json:"id"`
	Label string      `json:"label"`
	Kind  string      `json:"kind"`
	Box   []float64   `json:"box"`
	Ends  [][]float64 `json:"ends"`
}

func (r region) lineEnds() *[2][2]float64 {
	if len(r.Ends) != 2 {
		return nil
	}
	return &[2][2]float64{{r.Ends[0][0], r.Ends[0][1]}, {r.Ends[1][0], r.Ends[1][1]}}
}

type explainerMark struct {
	Type          string                    `json:"type"`
	Region        string                    `json:"region"`
	Frame         string                    `json:"frame"`
	Points        markPoints                `json:"points"`
	Dashed        bool                      `json:"dashed"`
	Arrow         bool                      `json:"arrow"`
	From          string                    `json:"from"`
	To            string                    `json:"to"`
	Through       string                    `json:"through"`
	Parallel      string                    `json:"parallel"`
	Perpendicular string                    `json:"perpendicular"`
	At            string                    `json:"at"`
	Between       []string                  `json:"between"`
	Offset        float64                   `json:"offset"`
	Along         string                    `json:"along"`
	Edge          string                    `json:"edge"`
	Regions       []string                  `json:"regions"`
	Trend         bool                      `json:"trend"`
	Fit           markPoints                `json:"fit"`
	Radius        float64                   `json:"radius"`
	Fill          bool                      `json:"fill"`
	Texts         []string                  `json:"texts"`
	Tone          int                       `json:"tone"`
	Segments      [][2][2]float64           `json:"segments"`
	Shape         string                    `json:"shape"`
	Around        []string                  `json:"around"`
	Via           []viaPoint                `json:"via"`
	Emphasis      models.AnnotationEmphasis `json:"emphasis"`
	Text          string                    `json:"text"`
}

type markPoints [][2]float64

func (p *markPoints) UnmarshalJSON(data []byte) error {
	var many [][2]float64
	if err := json.Unmarshal(data, &many); err == nil {
		*p = many
		return nil
	}
	var one [2]float64
	if err := json.Unmarshal(data, &one); err != nil {
		*p = nil
		return nil
	}
	*p = markPoints{one}
	return nil
}

type explainerStep struct {
	Say    string            `json:"say"`
	Keep   bool              `json:"keep"`
	Sketch *sketchSpec       `json:"sketch"`
	Marks  []json.RawMessage `json:"marks"`
}

func RunPipeline(ctx context.Context, svc *ai.AnnotateService, in PipelineInput, onStep func(models.AnnotateStep)) (*Assembler, PipelineStats, error) {
	start := time.Now()
	in.inks = sync.OnceValues(func() (*inkMap, bool) { return newInkMap(in.Image) })
	stats := PipelineStats{FirstStepMs: -1}
	assembler := newAssembler(in.Width, in.Height)
	emit := func(step models.AnnotateStep) {
		if stats.FirstStepMs < 0 {
			stats.FirstStepMs = time.Since(start).Milliseconds()
		}
		onStep(step)
	}

	catalog := startCatalog(ctx, svc, in)
	frames := startFrames(ctx, svc, in)
	said, openerErr := runOpener(ctx, svc, in, assembler, emit)

	regions := catalog.awaitRegions()
	stats.CatalogMs = time.Since(start).Milliseconds()
	stats.Regions = len(regions)
	readFrames := frames.await(&stats)

	explainerErr := newExplainRun(svc, in, assembler, catalog, regions, readFrames).explain(ctx, said, emit)

	<-catalog.verifyDone
	stats.Corrections = len(catalog.corrections)
	if assembler.Steps() == 0 {
		return assembler, stats, errors.Join(errNoSteps, openerErr, explainerErr)
	}
	if explainerErr != nil {
		global.Logger.Warn("annotate: explainer failed after opener", "error", explainerErr.Error())
	}
	return assembler, stats, nil
}

func streamSteps(onStep func(explainerStep)) func(string) {
	tracker := &stepTracker{}
	return func(delta string) {
		for _, raw := range tracker.Feed(delta) {
			var step explainerStep
			if err := json.Unmarshal(raw, &step); err != nil {
				if err := json.Unmarshal(jsonutil.RepairUnescapedQuotes(raw), &step); err != nil {
					global.Logger.Warn("annotate: dropping malformed step", "error", err.Error())
					continue
				}
			}
			onStep(step)
		}
	}
}

func readRegions(ctx context.Context, svc *ai.AnnotateService, in PipelineInput) ([]region, error) {
	content, err := svc.Call(ctx, ai.AnnotateCall{
		Label:  "reader",
		Model:  svc.ReaderModel(),
		System: prompt.AnnotateReaderInstruction,
		Text:   prompt.ComposeAnnotateReaderPrompt(in.Question, in.Width, in.Height),
		Image:  &ai.AnnotateImage{Data: in.Image, MediaType: in.MediaType},
	}, nil)
	if err != nil {
		return nil, err
	}
	var parsed struct {
		Regions []region `json:"regions"`
	}
	if err := decodeModelJSON(content, &parsed); err != nil {
		return nil, err
	}

	regions := make([]region, 0, len(parsed.Regions))
	seen := map[string]bool{}
	var ink *inkMap
	for _, r := range parsed.Regions {
		box, ok := cleanBox(r.Box, in.Width, in.Height)
		if !ok || r.ID == "" || seen[r.ID] {
			continue
		}
		seen[r.ID] = true
		r.Box = box
		r.Ends = cleanEnds(r.Kind, r.Ends, in.Width, in.Height)
		if r.Kind == "point" {
			if ink == nil {
				ink, _ = in.inkMap()
			}
			if ink != nil {
				if snapped, ok := snapPoint(ink, r.Box); ok {
					r.Box = snapped
				}
			}
		}
		if ends := r.lineEnds(); ends != nil {
			if ink == nil {
				ink, _ = in.inkMap()
			}
			snapped := false
			if ink != nil {
				var refined [2][2]float64
				if refined, snapped = snapLineEnds(ink, *ends); snapped {
					r.Ends = [][]float64{{refined[0][0], refined[0][1]}, {refined[1][0], refined[1][1]}}
				}
			}
			if !snapped && ink != nil && ink.sparseAlong(*ends) {
				continue
			}
			if !snapped {
				r.Ends = nil
			}
			if !snapped && !endsFitBox(r.Ends, r.Box) {
				r.Ends = nil
			}
		}
		regions = append(regions, r)
		if len(regions) == maxRegions {
			break
		}
	}
	return regions, nil
}

func verifyRegions(ctx context.Context, svc *ai.AnnotateService, in PipelineInput, regions []region) map[string][]float64 {
	corrections := map[string][]float64{}
	numbered := make([]numberedBox, len(regions))
	promptRegions := make([]prompt.AnnotateRegion, len(regions))
	for i, r := range regions {
		numbered[i] = numberedBox{Number: i + 1, Box: [4]float64{r.Box[0], r.Box[1], r.Box[2], r.Box[3]}}
		promptRegions[i] = prompt.AnnotateRegion{ID: r.ID, Label: r.Label}
	}
	overlay, err := drawNumberedBoxes(in.Image, numbered)
	if err != nil {
		global.Logger.Warn("annotate: placement check skipped", "error", err.Error())
		return corrections
	}

	content, err := svc.Call(ctx, ai.AnnotateCall{
		Label:   "verify",
		Model:   svc.ReaderModel(),
		System:  prompt.AnnotateVerifyInstruction,
		Text:    prompt.ComposeAnnotateVerifyPrompt(promptRegions, in.Width, in.Height),
		Image:   &ai.AnnotateImage{Data: overlay, MediaType: "image/jpeg"},
		OneShot: true,
	}, nil)
	if err != nil {
		global.Logger.Warn("annotate: placement check failed, keeping reader boxes", "error", err.Error())
		return corrections
	}
	var parsed struct {
		Corrections []struct {
			ID  string    `json:"id"`
			Box []float64 `json:"box"`
		} `json:"corrections"`
	}
	if err := decodeModelJSON(content, &parsed); err != nil {
		global.Logger.Warn("annotate: placement check unreadable, keeping reader boxes", "error", err.Error())
		return corrections
	}
	for _, c := range parsed.Corrections {
		if box, ok := cleanBox(c.Box, in.Width, in.Height); ok {
			corrections[c.ID] = box
		}
	}
	return corrections
}

func decodeModelJSON(content string, dest any) error {
	err := jsonutil.DecodeLenient(content, dest)
	if errors.Is(err, jsonutil.ErrNoJSON) {
		return fmt.Errorf("annotation: no JSON in model output")
	}
	if err != nil {
		return fmt.Errorf("annotation: decoding model output: %w", err)
	}
	return nil
}

func endsFitBox(ends [][]float64, box []float64) bool {
	if len(ends) != 2 {
		return true
	}
	slack := lineEndsSlackFrac * math.Hypot(box[2]-box[0], box[3]-box[1])
	for _, p := range ends {
		if p[0] < box[0]-slack || p[0] > box[2]+slack || p[1] < box[1]-slack || p[1] > box[3]+slack {
			return false
		}
	}
	return true
}

func cleanEnds(kind string, ends [][]float64, width, height int) [][]float64 {
	if kind != "line" || len(ends) != 2 {
		return nil
	}
	cleaned := make([][]float64, 2)
	for i, p := range ends {
		if len(p) != 2 || math.IsNaN(p[0]) || math.IsNaN(p[1]) || math.IsInf(p[0], 0) || math.IsInf(p[1], 0) {
			return nil
		}
		cleaned[i] = []float64{clamp(p[0], 0, float64(width)), clamp(p[1], 0, float64(height))}
	}
	if math.Hypot(cleaned[1][0]-cleaned[0][0], cleaned[1][1]-cleaned[0][1]) < minRelationLengthPx {
		return nil
	}
	return cleaned
}

func cleanBox(box []float64, width, height int) ([]float64, bool) {
	if len(box) != 4 {
		return nil, false
	}
	for _, v := range box {
		if math.IsNaN(v) || math.IsInf(v, 0) {
			return nil, false
		}
	}
	w, h := float64(width), float64(height)
	x1, y1 := clamp(box[0], 0, w), clamp(box[1], 0, h)
	x2, y2 := clamp(box[2], 0, w), clamp(box[3], 0, h)
	if x2 <= x1 || y2 <= y1 {
		return nil, false
	}
	return []float64{x1, y1, x2, y2}, true
}

func DrawingLevel(annotations []models.Annotation) int {
	rung := 4
	for _, a := range annotations {
		switch a.Space {
		case "frame", "sketch":
			return 1
		case "relation", "freehand":
			rung = 2
		default:
			if rung > 3 {
				rung = 3
			}
		}
	}
	return rung
}

func hasArrowField(raw json.RawMessage) bool {
	var fields map[string]json.RawMessage
	if json.Unmarshal(raw, &fields) != nil {
		return false
	}
	_, ok := fields["arrow"]
	return ok
}

func frameRole(m explainerMark, frame *Frame) models.AnnotationRole {
	if m.Type == "text" && frame.Outside(m.Points) {
		return "construction"
	}
	return dashedRole(m.Dashed)
}

func dashedRole(dashed bool) models.AnnotationRole {
	if dashed {
		return "construction"
	}
	return ""
}

func nearBox(snapped, box []float64) bool {
	w, h := box[2]-box[0], box[3]-box[1]
	cx, cy := (snapped[0]+snapped[2])/2, (snapped[1]+snapped[3])/2
	return cx >= box[0]-w && cx <= box[2]+w && cy >= box[1]-h && cy <= box[3]+h
}

func expandSet(m explainerMark) []explainerMark {
	switch {
	case len(m.Segments) > 0 && m.Type == "line":
		parts := make([]explainerMark, 0, len(m.Segments))
		for _, seg := range m.Segments {
			part := m
			part.Segments = nil
			part.Points = markPoints{seg[0], seg[1]}
			parts = append(parts, part)
		}
		return parts
	case m.Type == "marker" && len(m.Points) > 1 && len(m.Fit) == 0:
		parts := make([]explainerMark, 0, len(m.Points))
		for _, p := range m.Points {
			part := m
			part.Points = markPoints{p}
			parts = append(parts, part)
		}
		return parts
	case m.Type == "text" && len(m.Texts) > 0 && len(m.Points) == len(m.Texts):
		parts := make([]explainerMark, 0, len(m.Points))
		for i, p := range m.Points {
			part := m
			part.Points = markPoints{p}
			part.Text = m.Texts[i]
			part.Texts = nil
			parts = append(parts, part)
		}
		return parts
	}
	return []explainerMark{m}
}
