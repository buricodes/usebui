package anthropic

import (
	"encoding/json"
	"strings"
	"time"

	"server-bui/pkg/apperr"
)

type streamRun struct {
	start   time.Time
	text    strings.Builder
	result  Result
	onText  func(string)
	onBlock func(Block)
	blocks  map[int]*Block
	parts   *assembler
}

func newStreamRun(onText func(string), onBlock func(Block)) *streamRun {
	return &streamRun{
		start:   time.Now(),
		result:  Result{FirstTextMs: -1},
		onText:  onText,
		onBlock: onBlock,
		blocks:  map[int]*Block{},
		parts:   newAssembler(),
	}
}

var streamHandlers = map[string]func(*streamRun, streamEvent) error{
	"error":               (*streamRun).failed,
	"message_start":       (*streamRun).messageStart,
	"content_block_start": (*streamRun).blockStart,
	"content_block_delta": (*streamRun).blockDelta,
	"content_block_stop":  (*streamRun).blockStop,
	"message_delta":       (*streamRun).messageDelta,
}

func (s *streamRun) handle(event streamEvent) error {
	if handler, ok := streamHandlers[event.Type]; ok {
		return handler(s, event)
	}
	return nil
}

func (s *streamRun) failed(event streamEvent) error {
	if event.Error == nil {
		return nil
	}
	return apperr.Upstream(apperr.ProviderAnthropic, 0, event.Error.Type+": "+event.Error.Message)
}

func (s *streamRun) messageStart(event streamEvent) error {
	if event.Message != nil && event.Message.Usage != nil {
		usage := event.Message.Usage
		s.result.Usage.InputTokens = usage.InputTokens
		s.result.Usage.CacheCreationInputTokens = usage.CacheCreationInputTokens
		s.result.Usage.CacheReadInputTokens = usage.CacheReadInputTokens
		s.result.Usage.CacheCreation = usage.CacheCreation
	}
	return nil
}

func (s *streamRun) blockStart(event streamEvent) error {
	s.parts.start(event.Index, event.ContentBlock)
	var head struct {
		Type string `json:"type"`
	}
	if s.onBlock == nil || json.Unmarshal(event.ContentBlock, &head) != nil || head.Type == "text" {
		return nil
	}
	s.blocks[event.Index] = &Block{Type: head.Type, Start: event.ContentBlock}
	return nil
}

func (s *streamRun) blockDelta(event streamEvent) error {
	if event.Delta == nil {
		return nil
	}
	s.parts.delta(event.Index, event.Delta)
	if block, ok := s.blocks[event.Index]; ok && event.Delta.Type == "input_json_delta" {
		block.Input += event.Delta.PartialJSON
		return nil
	}
	if event.Delta.Type != "text_delta" {
		return nil
	}
	if s.result.FirstTextMs < 0 {
		s.result.FirstTextMs = time.Since(s.start).Milliseconds()
	}
	s.text.WriteString(event.Delta.Text)
	if s.onText != nil {
		s.onText(event.Delta.Text)
	}
	return nil
}

func (s *streamRun) blockStop(event streamEvent) error {
	s.parts.stop(event.Index)
	if block, ok := s.blocks[event.Index]; ok {
		delete(s.blocks, event.Index)
		s.onBlock(*block)
	}
	return nil
}

func (s *streamRun) messageDelta(event streamEvent) error {
	if event.Delta != nil && event.Delta.StopReason != "" {
		s.result.StopReason = event.Delta.StopReason
	}
	if event.Usage == nil {
		return nil
	}
	s.result.Usage = s.result.Usage.merge(*event.Usage)
	return nil
}
