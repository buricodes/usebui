package act

import (
	"encoding/json"
	"strings"
)

type fields map[string]json.RawMessage

type lineParser struct {
	pending  strings.Builder
	onObject func(fields)
}

func newLineParser(onObject func(fields)) *lineParser {
	return &lineParser{onObject: onObject}
}

func (p *lineParser) Write(delta string) {
	for {
		newline := strings.IndexByte(delta, '\n')
		if newline < 0 {
			p.pending.WriteString(delta)
			return
		}
		p.pending.WriteString(delta[:newline])
		p.line(p.pending.String())
		p.pending.Reset()
		delta = delta[newline+1:]
	}
}

func (p *lineParser) Flush() {
	if p.pending.Len() == 0 {
		return
	}
	p.line(p.pending.String())
	p.pending.Reset()
}

func (p *lineParser) line(raw string) {
	start := strings.IndexByte(raw, '{')
	if start < 0 {
		return
	}
	decoder := json.NewDecoder(strings.NewReader(raw[start:]))
	for decoder.More() {
		var object fields
		if decoder.Decode(&object) != nil || object == nil {
			return
		}
		p.onObject(object)
	}
}
