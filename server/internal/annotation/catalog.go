package annotation

import (
	"context"
	"strings"

	"server-bui/global"
	"server-bui/internal/models"
	"server-bui/internal/prompt"
	"server-bui/internal/service/ai"
)

type catalogRun struct {
	readCh      chan catalogRead
	verifyDone  chan struct{}
	corrections map[string][]float64
}

type catalogRead struct {
	regions []region
	err     error
}

func startCatalog(ctx context.Context, svc *ai.AnnotateService, in PipelineInput) *catalogRun {
	c := &catalogRun{
		readCh:      make(chan catalogRead, 1),
		verifyDone:  make(chan struct{}),
		corrections: map[string][]float64{},
	}
	go func() {
		regions, err := readRegions(ctx, svc, in)
		c.readCh <- catalogRead{regions: regions, err: err}
		if err == nil && svc.VerifyPlacement() && len(regions) > 0 {
			c.corrections = verifyRegions(ctx, svc, in, regions)
		}
		close(c.verifyDone)
	}()
	return c
}

func (c *catalogRun) awaitRegions() []region {
	read := <-c.readCh
	if read.err != nil {
		global.Logger.Warn("annotate: page reader failed, explaining without marks", "error", read.err.Error())
	}
	return read.regions
}

type framesRun struct {
	ch chan framesRead
}

type framesRead struct {
	frames   []*Frame
	rejected []string
	err      error
}

func startFrames(ctx context.Context, svc *ai.AnnotateService, in PipelineInput) framesRun {
	run := framesRun{ch: make(chan framesRead, 1)}
	if !svc.FramesEnabled() {
		run.ch <- framesRead{}
		return run
	}
	go func() {
		frames, rejected, err := ReadFrames(ctx, svc, in)
		run.ch <- framesRead{frames: frames, rejected: rejected, err: err}
	}()
	return run
}

func (f framesRun) await(stats *PipelineStats) []*Frame {
	read := <-f.ch
	if read.err != nil {
		global.Logger.Warn("annotate: frame reader failed, drawing without frames", "error", read.err.Error())
	}
	stats.Frames = len(read.frames)
	stats.FramesRejected = read.rejected
	for _, frame := range read.frames {
		if frame.Repaired {
			stats.FramesRepaired++
		}
	}
	return read.frames
}

func runOpener(ctx context.Context, svc *ai.AnnotateService, in PipelineInput, assembler *Assembler, emit func(models.AnnotateStep)) ([]string, error) {
	var said []string
	_, err := svc.Call(ctx, ai.AnnotateCall{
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
	if err != nil {
		global.Logger.Warn("annotate: opener failed, continuing without it", "error", err.Error())
	}
	return said, err
}
