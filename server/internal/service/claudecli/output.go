package claudecli

import (
	"cmp"
	"encoding/json"
	"strings"
	"time"
)

type outputUsage struct {
	InputTokens              int `json:"input_tokens"`
	OutputTokens             int `json:"output_tokens"`
	CacheReadInputTokens     int `json:"cache_read_input_tokens"`
	CacheCreationInputTokens int `json:"cache_creation_input_tokens"`
}

type outputLine struct {
	Type  string `json:"type"`
	Event *struct {
		Type  string `json:"type"`
		Delta *struct {
			Type string `json:"type"`
			Text string `json:"text"`
		} `json:"delta"`
	} `json:"event"`
	IsError bool         `json:"is_error"`
	Result  string       `json:"result"`
	Subtype string       `json:"subtype"`
	Usage   *outputUsage `json:"usage"`
}

type outputReader struct {
	start        time.Time
	onText       func(string)
	text         strings.Builder
	firstTokenMs int64
	failure      string
	usage        outputUsage
	finished     bool
}

func newOutputReader(start time.Time, onText func(string)) *outputReader {
	return &outputReader{start: start, onText: onText, firstTokenMs: -1}
}

func (r *outputReader) line(raw []byte) {
	var line outputLine
	if json.Unmarshal(raw, &line) != nil {
		return
	}
	switch line.Type {
	case "stream_event":
		r.streamEvent(line)
	case "result":
		r.result(line)
	}
}

func (r *outputReader) streamEvent(line outputLine) {
	event := line.Event
	if event == nil || event.Type != "content_block_delta" || event.Delta == nil || event.Delta.Type != "text_delta" {
		return
	}
	r.emit(event.Delta.Text)
}

func (r *outputReader) result(line outputLine) {
	r.finished = true
	if line.Usage != nil {
		r.usage = *line.Usage
	}
	if line.IsError {
		r.failure = cmp.Or(line.Result, line.Subtype, "error")
		return
	}
	if r.text.Len() == 0 && line.Result != "" {
		r.emit(line.Result)
	}
}

func (r *outputReader) emit(text string) {
	if text == "" {
		return
	}
	if r.firstTokenMs < 0 {
		r.firstTokenMs = time.Since(r.start).Milliseconds()
	}
	r.text.WriteString(text)
	if r.onText != nil {
		r.onText(text)
	}
}
