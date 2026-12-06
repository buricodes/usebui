package panel

import (
	"context"
	"encoding/json"
	"time"

	"server-bui/global"
	"server-bui/internal/models"
	"server-bui/internal/panel"
	"server-bui/internal/prompt"
	"server-bui/internal/service/ai"
	"server-bui/internal/service/anthropic"
	"server-bui/pkg/setting"
)

const (
	maxParts   = 40
	deltaEvery = 120 * time.Millisecond
)

type Stats struct {
	ReadRequested bool
	Searches      int
	Fetches       int
	InputTokens   int
	OutputTokens  int
	Parts         int
	Dropped       int
	FirstPartMs   int64
	FirstTokenMs  int64
	SkippedChars  int
	Kinds         []string
}

type Service struct {
	model *ai.TextModel
	web   panel.WebLimits
}

func NewService(model *ai.TextModel, web panel.WebLimits) *Service {
	return &Service{model: model, web: web}
}

type PartHandler func(index int, part json.RawMessage, citations []models.PanelCitation)

type Sink struct {
	Activity func(text string)
	Web      func(pages []models.PanelCitation)
	Read     func(pages []models.PanelCitation)
	Start    func(index int, kind models.PanelPartKind)
	Delta    PartHandler
	Part     PartHandler
}

type build struct {
	material    panel.Material
	sources     panel.Sources
	start       time.Time
	stats       Stats
	sink        Sink
	reader      panel.ObjectReader
	started     bool
	lastDelta   time.Time
	lastPreview string
	canRead     bool
	canAskWeb   bool
	offerRead   bool
	offerWeb    bool
	stop        context.CancelFunc
	read        []models.PanelCitation
	webAsked    bool
	webQuery    string
	strayTool   bool
}

type attempt struct {
	tools  []json.RawMessage
	betas  []string
	choice json.RawMessage
	note   string
}

func (b *build) take(line string) {
	b.started, b.lastPreview = false, ""
	if b.full() || b.read != nil {
		return
	}
	part, kind, err := panel.Check(line, b.material)
	if err != nil {
		b.stats.Dropped++
		global.Logger.Warn("panel part dropped", "kind", kind, "error", err.Error(), global.UserPreview("line", line, 300))
		return
	}
	if b.stats.Parts == 0 {
		b.stats.FirstPartMs = time.Since(b.start).Milliseconds()
	}
	part, citations := b.sources.Cite(part)
	b.sink.Part(b.stats.Parts, part, citations)
	b.stats.Parts++
	b.stats.Kinds = append(b.stats.Kinds, string(kind))
	if b.stats.Parts >= maxParts {
		b.stop()
	}
}

func (b *build) full() bool {
	return b.stats.Parts >= maxParts
}

func (b *build) announce(pending string) {
	if b.started || b.sink.Start == nil {
		return
	}
	if kind, ok := panel.PendingKind(pending); ok && panel.IsPartKind(kind) {
		b.started = true
		b.sink.Start(b.stats.Parts, kind)
	}
}

func (b *build) preview() {
	pending := b.reader.Pending()
	if pending == "" || b.full() {
		return
	}
	b.announce(pending)
	if b.sink.Delta == nil || time.Since(b.lastDelta) < deltaEvery {
		return
	}
	part, ok := panel.Preview(pending, b.material)
	if !ok || string(part) == b.lastPreview {
		return
	}
	b.lastDelta, b.lastPreview = time.Now(), string(part)
	part, citations := b.sources.Cite(part)
	b.sink.Delta(b.stats.Parts, part, citations)
}

func (b *build) feed(delta string) {
	if b.stats.FirstTokenMs == 0 {
		b.stats.FirstTokenMs = time.Since(b.start).Milliseconds()
	}
	if b.stats.Parts == 0 && b.stats.Dropped == 0 {
		b.stats.SkippedChars += len(delta)
	}
	for _, line := range b.reader.Feed(delta) {
		b.take(line)
	}
	b.preview()
}

func (b *build) askedForMore(block anthropic.Block) bool {
	if b.stats.Parts > 0 || b.read != nil || b.webAsked {
		return false
	}
	if pages, ok := panel.ReadRequest(block.Type, block.Start, block.Input, b.sources); ok && b.canRead {
		b.read = pages
		b.stop()
		return true
	}
	if query, ok := panel.WebRequest(block.Type, block.Start, block.Input); ok && b.canAskWeb {
		b.webAsked, b.webQuery = true, query
		b.stop()
		return true
	}
	return false
}

func (b *build) block(block anthropic.Block) {
	if b.askedForMore(block) {
		return
	}
	if text, ok := panel.WebActivity(block.Type, block.Start, block.Input); ok && b.sink.Activity != nil {
		b.sink.Activity(text)
	}
	var pages []models.PanelCitation
	for _, link := range panel.WebResults(block.Type, block.Start) {
		if page, added := b.sources.AddWeb(link); added {
			pages = append(pages, page)
		}
	}
	if len(pages) > 0 && b.sink.Web != nil {
		b.sink.Web(pages)
	}
}

func (b *build) record(result anthropic.Result) {
	usage := result.Usage
	b.stats.InputTokens += usage.InputTokens + usage.CacheCreationInputTokens + usage.CacheReadInputTokens
	b.stats.OutputTokens += usage.OutputTokens
	if use := result.Usage.ServerToolUse; use != nil {
		b.stats.Searches += use.WebSearchRequests
		b.stats.Fetches += use.WebFetchRequests
	}
}

func (s *Service) firstAttempt(b *build) attempt {
	var first attempt
	if b.offerRead {
		first.tools = append(first.tools, panel.ReadTool())
	}
	if b.offerWeb {
		first.tools = append(first.tools, panel.WebRequestTool())
	}
	return first
}

func (s *Service) searchAttempt(query string) attempt {
	if query == "" {
		return attempt{}
	}
	tools, betas := panel.WebTools(s.web)
	return attempt{tools: tools, betas: betas, choice: panel.ForcedSearch(), note: "\n\nSearch the web once for exactly: " + query}
}

func (s *Service) run(ctx context.Context, payload models.PanelPayload, b *build, at attempt) error {
	callCtx, stop := context.WithCancel(ctx)
	defer stop()
	b.stop = stop
	b.reader, b.started, b.lastPreview = panel.ObjectReader{}, false, ""
	result, err := s.model.CompleteWithTools(callCtx, ai.ToolCall{
		System:      prompt.PanelSystemInstruction,
		Message:     prompt.ComposePanelPrompt(payload, &b.sources) + at.note,
		CachePrefix: prompt.PanelCachePrefix(payload.Page),
		Tools:       at.tools,
		Choice:      at.choice,
		Betas:       at.betas,
		OnText:      b.feed,
		OnBlock:     b.block,
	})
	b.record(result)
	if b.read != nil || b.full() || (b.webAsked && ctx.Err() == nil) {
		return nil
	}
	b.strayTool = err == nil && result.StopReason == anthropic.StopToolUse
	return err
}

func (s *Service) newBuild(payload models.PanelPayload, sink Sink) *build {
	b := &build{
		material:  panel.NewMaterial(payload.Page),
		sources:   panel.NewSources(payload.Page, payload.Journey),
		start:     time.Now(),
		sink:      sink,
		offerRead: sink.Read != nil && len(payload.Page.Links) > 0,
		offerWeb:  s.web.Searches > 0,
	}
	b.canRead = b.offerRead && len(payload.Linked) == 0
	b.canAskWeb = b.offerWeb && len(payload.Linked) == 0
	return b
}

func (s *Service) Build(ctx context.Context, payload models.PanelPayload, sink Sink) (Stats, error) {
	payload = panel.FitPayload(payload)
	b := s.newBuild(payload, sink)
	err := s.run(ctx, payload, b, s.firstAttempt(b))
	if b.read != nil {
		b.stats.ReadRequested = true
		b.sink.Read(b.read)
		return b.stats, nil
	}
	switch {
	case err == nil && b.webAsked:
		b.canAskWeb = false
		err = s.run(ctx, payload, b, s.searchAttempt(b.webQuery))
	case err == nil && b.strayTool:
		global.Logger.Warn("panel asked for a tool it could not use, writing without tools")
		b.canRead, b.canAskWeb = false, false
		err = s.run(ctx, payload, b, attempt{})
	}
	for _, line := range b.reader.Rest() {
		b.take(line)
	}
	return b.stats, err
}

func WebLimitsFrom(cfg setting.PanelSettings) panel.WebLimits {
	return panel.WebLimits{Searches: cfg.WebSearches, Fetches: cfg.WebFetches, FetchTokens: cfg.WebFetchTokens}
}
