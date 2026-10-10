package ai

import (
	"context"
	"encoding/base64"
	"fmt"
	"time"

	"server-bui/internal/service/anthropic"
	"server-bui/pkg/setting"
	"server-bui/pkg/slots"
)

type AnnotateService struct {
	client            *anthropic.Client
	readerModel       string
	explainerModel    string
	frameModel        string
	frames            bool
	freehand          bool
	explainerThinking bool
	effort            string
	disableThinking   bool
	verifyPlacement   bool
	maxTokens         int
	timeout           time.Duration
	sem               chan struct{}
}

type AnnotateImage struct {
	Data      []byte
	MediaType string
}

type AnnotateCall struct {
	Label   string
	Model   string
	System  string
	Text    string
	Image   *AnnotateImage
	Think   bool
	OneShot bool
}

func NewAnnotateService(apiKey string, cfg setting.AnnotateSettings) *AnnotateService {
	return &AnnotateService{
		client:            anthropic.New(apiKey),
		readerModel:       cfg.Model,
		explainerModel:    cfg.ExplainerModel,
		frameModel:        cfg.FrameModel,
		frames:            cfg.Frames,
		freehand:          cfg.Freehand,
		explainerThinking: cfg.ExplainerThinking,
		effort:            cfg.Effort,
		disableThinking:   cfg.DisableThinking,
		verifyPlacement:   cfg.VerifyPlacement,
		maxTokens:         cfg.MaxTokens,
		timeout:           time.Duration(cfg.TimeoutSeconds) * time.Second,
		sem:               make(chan struct{}, cfg.MaxConcurrent),
	}
}

func (s *AnnotateService) Available() bool {
	return s.client.Available()
}

func (s *AnnotateService) ReaderModel() string {
	return s.readerModel
}

func (s *AnnotateService) ExplainerModel() string {
	return s.explainerModel
}

func (s *AnnotateService) FrameModel() string {
	return s.frameModel
}

func (s *AnnotateService) ExplainerThinking() bool {
	return s.explainerThinking
}

func (s *AnnotateService) FreehandEnabled() bool {
	return s.freehand
}

func (s *AnnotateService) FramesEnabled() bool {
	return s.frames && s.frameModel != ""
}

func (s *AnnotateService) VerifyPlacement() bool {
	return s.verifyPlacement
}

func (s *AnnotateService) Call(ctx context.Context, call AnnotateCall, onDelta func(string)) (string, error) {
	release, err := slots.Acquire(ctx, s.sem)
	if err != nil {
		return "", err
	}
	defer release()

	timeoutCtx, cancel := context.WithTimeout(ctx, s.timeout)
	defer cancel()

	content := []anthropic.ContentBlock{}
	if call.Image != nil {
		content = append(content, anthropic.ContentBlock{
			Type: "image",
			Source: &anthropic.ImageSource{
				Type:      "base64",
				MediaType: call.Image.MediaType,
				Data:      base64.StdEncoding.EncodeToString(call.Image.Data),
			},
			CacheControl: cacheUnless(call.OneShot),
		})
	}
	content = append(content, anthropic.Text(call.Text))
	system := anthropic.Text(call.System)
	system.CacheControl = cacheUnless(call.OneShot)

	req := anthropic.Request{
		Model:     call.Model,
		MaxTokens: s.maxTokens,
		System:    []anthropic.ContentBlock{system},
		Messages:  anthropic.UserMessage(content...),
	}
	if s.effort != "" && anthropic.SupportsEffort(call.Model) {
		req.OutputConfig = &anthropic.OutputConfig{Effort: s.effort}
	}
	if s.disableThinking && !call.Think {
		req.Thinking = &anthropic.Thinking{Type: "disabled"}
	}

	result, err := s.client.Stream(timeoutCtx, call.Label, req, onDelta)
	if err != nil {
		return "", err
	}
	if result.StopReason == anthropic.StopRefusal {
		return "", fmt.Errorf("annotate: model declined the request")
	}
	return result.Text, nil
}

func cacheUnless(oneShot bool) *anthropic.CacheControl {
	if oneShot {
		return nil
	}
	return anthropic.Ephemeral
}
