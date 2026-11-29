package act

import (
	"context"
	"strings"
	"time"

	"server-bui/global"
	"server-bui/internal/models"
	"server-bui/internal/prompt"
	"server-bui/internal/service/ai"
	"server-bui/internal/service/anthropic"
	"server-bui/internal/service/brain"
)

const (
	defaultImageType = "image/jpeg"
	roundLimitLine   = "That's as many rounds as I get for one task, so I've stopped here."
	maxMessageChars  = 120_000
	maxShrinks       = 4
)

type Service struct {
	brain          brain.Brain
	speaker        Speaker
	maxRounds      int
	ttsConcurrency int
	memories       *memoryBook
	helpers        Helpers
}

func NewService(thinker brain.Brain, speaker Speaker, maxRounds, ttsConcurrency int) *Service {
	return &Service{brain: thinker, speaker: speaker, maxRounds: maxRounds, ttsConcurrency: ttsConcurrency}
}

func (s *Service) UseMemories(store Memories) {
	s.memories = newMemoryBook(store)
}

func (s *Service) UseHelpers(helpers Helpers) {
	s.helpers = helpers
}

func (s *Service) Run(ctx context.Context, userID int64, req models.ActRequest, out Emitter) {
	ctx, cancel := context.WithCancel(ctx)
	defer cancel()
	serial := &serialOut{out: out}
	r := &run{
		start:        time.Now(),
		req:          req,
		view:         viewOf(req),
		out:          serial,
		voice:        newVoice(ctx, s.speaker, s.ttsConcurrency, serial),
		firstTokenMs: -1,
		firstStepMs:  -1,
	}
	defer r.voice.wait()
	if !s.RoundAllowed(req.Round) {
		global.Logger.Warn("act round limit reached", "round", req.Round)
		serial.Emit(models.ActEventNameError, models.ActError{Stage: models.ErrorStageLLM, Message: roundLimitLine})
		return
	}
	defer s.prepare(ctx, userID)
	known := s.memories.known(ctx, userID, req)
	r.memo = memoryActions{book: s.memories, userID: userID, req: req, known: known}
	r.helpers = helperActions{helpers: s.helpers, userID: userID, page: pageLine(req.Context)}
	content := actContent(req, prompt.ActExtras{Memories: known, Helpers: r.helpers.briefs(req)})
	r.logStart(s.brain.Name(), len(content))
	parser := newLineParser(r.onObject)
	result, err := s.brain.Think(ctx, brain.Call{
		UserID:  userID,
		System:  prompt.ActSystemInstruction,
		Content: content,
		OnText:  r.onText(parser),
	})
	parser.Flush()
	if err != nil {
		r.failed(err)
		return
	}
	r.voice.wait()
	r.finish(result)
}

func pageLine(ctx models.BrowserContext) string {
	if ctx.URL == "" {
		return ctx.Title
	}
	return ctx.Title + " (" + ctx.URL + ")"
}

func actContent(req models.ActRequest, extras prompt.ActExtras) []anthropic.ContentBlock {
	mediaType, data := screenshotData(req.Screenshot)
	blocks := []anthropic.ContentBlock{anthropic.Text(messageWithin(req, data != "", extras))}
	if data != "" {
		blocks = append(blocks, anthropic.Base64Image(mediaType, data))
	}
	blocks = append(blocks, ai.GesturePictures(req.Gestures)...)
	return blocks
}

func messageWithin(req models.ActRequest, hasScreenshot bool, extras prompt.ActExtras) string {
	text := prompt.ComposeActMessage(req, hasScreenshot, extras)
	before := len(text)
	for shrinks := 0; len(text) > maxMessageChars && shrinks < maxShrinks; shrinks++ {
		req.Context = models.ShrinkContext(req.Context)
		text = prompt.ComposeActMessage(req, hasScreenshot, extras)
	}
	if len(text) != before {
		global.Logger.Warn("act page too big, trimmed", "chars", before, "trimmedTo", len(text))
	}
	return text
}

func screenshotData(screenshot string) (mediaType, data string) {
	rest, isDataURL := strings.CutPrefix(screenshot, "data:")
	if !isDataURL {
		return defaultImageType, screenshot
	}
	head, data, ok := strings.Cut(rest, ",")
	if !ok {
		return defaultImageType, ""
	}
	mediaType, _, _ = strings.Cut(head, ";")
	if !strings.HasPrefix(mediaType, "image/") {
		mediaType = defaultImageType
	}
	return mediaType, data
}

func (s *Service) RoundAllowed(round int) bool {
	return round < s.maxRounds
}

func CountsAsQuestion(req models.ActRequest) bool {
	return req.Round == 0
}
