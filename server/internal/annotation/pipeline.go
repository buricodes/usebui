package annotation

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"math"
	"strings"
	"time"

	"server-bui/global"
	"server-bui/internal/prompt"
	"server-bui/internal/service/ai"
	"server-bui/pkg/jsonutil"
)

const maxRegions = 8

var ErrNoSteps = errors.New("annotation: no steps produced")

type PipelineInput struct {
	Question    string
	PageContext string
	Image       []byte
	MediaType   string
	Width       int
	Height      int
}

type PipelineStats struct {
	FirstStepMs int64
	CatalogMs   int64
	Regions     int
	Corrections int
}

type region struct {
	ID    string    `json:"id"`
	Label string    `json:"label"`
	Kind  string    `json:"kind"`
	Box   []float64 `json:"box"`
}

type explainerMark struct {
	Type     string `json:"type"`
	Region   string `json:"region"`
	Emphasis string `json:"emphasis"`
	Text     string `json:"text"`
}

type explainerStep struct {
	Say   string          `json:"say"`
	Marks []explainerMark `json:"marks"`
}

func RunPipeline(ctx context.Context, svc *ai.AnnotateService, in PipelineInput, onStep func(Step)) (*Assembler, PipelineStats, error) {
	start := time.Now()
	stats := PipelineStats{FirstStepMs: -1}
	assembler := NewAssembler(in.Width, in.Height)
	emit := func(step Step) {
		if stats.FirstStepMs < 0 {
			stats.FirstStepMs = time.Since(start).Milliseconds()
		}
		onStep(step)
	}

	type readResult struct {
		regions []region
		err     error
	}
	readCh := make(chan readResult, 1)
	corrections := map[string][]float64{}
	verifyDone := make(chan struct{})
	go func() {
		regions, err := readRegions(ctx, svc, in)
		readCh <- readResult{regions: regions, err: err}
		if err == nil && svc.VerifyPlacement() && len(regions) > 0 {
			corrections = verifyRegions(ctx, svc, in, regions)
		}
		close(verifyDone)
	}()

	var said []string
	_, openerErr := svc.Call(ctx, ai.AnnotateCall{
		Label:  "opener",
		Model:  svc.ExplainerModel(),
		System: prompt.AnnotateOpenerInstruction,
		Text:   prompt.ComposeAnnotateOpenerPrompt(in.Question, in.PageContext),
	}, streamSteps(func(step explainerStep) {
		if strings.TrimSpace(step.Say) == "" {
			return
		}
		said = append(said, step.Say)
		emit(assembler.AddStep(step.Say, nil))
	}))
	if openerErr != nil {
		global.Logger.Warn("annotate: opener failed, continuing without it", "error", openerErr.Error())
	}

	read := <-readCh
	stats.CatalogMs = time.Since(start).Milliseconds()
	stats.Regions = len(read.regions)
	if read.err != nil {
		global.Logger.Warn("annotate: page reader failed, explaining without marks", "error", read.err.Error())
	}

	byID := make(map[string]region, len(read.regions))
	promptRegions := make([]prompt.AnnotateRegion, 0, len(read.regions))
	for _, r := range read.regions {
		byID[r.ID] = r
		promptRegions = append(promptRegions, prompt.AnnotateRegion{
			ID: r.ID, Label: r.Label, Kind: r.Kind,
			W: int(r.Box[2] - r.Box[0]), H: int(r.Box[3] - r.Box[1]),
		})
	}
	boxFor := func(id string) []float64 {
		<-verifyDone
		if box, ok := corrections[id]; ok {
			return box
		}
		return byID[id].Box
	}

	_, explainerErr := svc.Call(ctx, ai.AnnotateCall{
		Label:  "explainer",
		Model:  svc.ExplainerModel(),
		System: prompt.AnnotateExplainerInstruction,
		Text:   prompt.ComposeAnnotateExplainerPrompt(in.Question, in.PageContext, strings.Join(said, " "), promptRegions),
	}, streamSteps(func(step explainerStep) {
		marks := make([]rawAnnotation, 0, len(step.Marks))
		for _, m := range step.Marks {
			if _, ok := byID[m.Region]; !ok {
				assembler.Drop(fmt.Sprintf("%s: unknown region %q", m.Type, m.Region))
				continue
			}
			marks = append(marks, rawAnnotation{Type: m.Type, Box: boxFor(m.Region), Text: m.Text, Emphasis: m.Emphasis})
		}
		if strings.TrimSpace(step.Say) == "" && len(marks) == 0 {
			return
		}
		emit(assembler.AddStep(step.Say, marks))
	}))

	<-verifyDone
	stats.Corrections = len(corrections)
	if assembler.Steps() == 0 {
		return assembler, stats, errors.Join(ErrNoSteps, openerErr, explainerErr)
	}
	if explainerErr != nil {
		global.Logger.Warn("annotate: explainer failed after opener", "error", explainerErr.Error())
	}
	return assembler, stats, nil
}

func streamSteps(onStep func(explainerStep)) func(string) {
	tracker := &StepTracker{}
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
	for _, r := range parsed.Regions {
		box, ok := cleanBox(r.Box, in.Width, in.Height)
		if !ok || r.ID == "" || seen[r.ID] {
			continue
		}
		seen[r.ID] = true
		r.Box = box
		regions = append(regions, r)
		if len(regions) == maxRegions {
			break
		}
	}
	return regions, nil
}

func verifyRegions(ctx context.Context, svc *ai.AnnotateService, in PipelineInput, regions []region) map[string][]float64 {
	corrections := map[string][]float64{}
	numbered := make([]NumberedBox, len(regions))
	promptRegions := make([]prompt.AnnotateRegion, len(regions))
	for i, r := range regions {
		numbered[i] = NumberedBox{Number: i + 1, Box: [4]float64{r.Box[0], r.Box[1], r.Box[2], r.Box[3]}}
		promptRegions[i] = prompt.AnnotateRegion{ID: r.ID, Label: r.Label}
	}
	overlay, err := DrawNumberedBoxes(in.Image, numbered)
	if err != nil {
		global.Logger.Warn("annotate: placement check skipped", "error", err.Error())
		return corrections
	}

	content, err := svc.Call(ctx, ai.AnnotateCall{
		Label:  "verify",
		Model:  svc.ReaderModel(),
		System: prompt.AnnotateVerifyInstruction,
		Text:   prompt.ComposeAnnotateVerifyPrompt(promptRegions, in.Width, in.Height),
		Image:  &ai.AnnotateImage{Data: overlay, MediaType: "image/jpeg"},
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
	extracted := jsonutil.ExtractJSON(content)
	if extracted == nil {
		return fmt.Errorf("annotation: no JSON in model output")
	}
	if err := json.Unmarshal(extracted, dest); err == nil {
		return nil
	}
	if err := json.Unmarshal(jsonutil.RepairUnescapedQuotes(extracted), dest); err == nil {
		return nil
	}
	if err := json.Unmarshal(jsonutil.ExtractFirstObject(content), dest); err != nil {
		return fmt.Errorf("annotation: decoding model output: %w", err)
	}
	return nil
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
