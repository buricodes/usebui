package anthropic

import (
	"bytes"
	"encoding/json"
	"sort"
	"strings"
)

type partBlock struct {
	fields map[string]any
	input  strings.Builder
}

type assembler struct {
	parts map[int]*partBlock
	done  map[int]json.RawMessage
}

func newAssembler() *assembler {
	return &assembler{parts: map[int]*partBlock{}, done: map[int]json.RawMessage{}}
}

func (a *assembler) start(index int, raw json.RawMessage) {
	decoder := json.NewDecoder(bytes.NewReader(raw))
	decoder.UseNumber()
	fields := map[string]any{}
	if decoder.Decode(&fields) == nil {
		a.parts[index] = &partBlock{fields: fields}
	}
}

func appendField(fields map[string]any, key, more string) {
	have, _ := fields[key].(string)
	fields[key] = have + more
}

func (a *assembler) delta(index int, delta *streamDelta) {
	part, ok := a.parts[index]
	if !ok {
		return
	}
	switch delta.Type {
	case "text_delta":
		appendField(part.fields, "text", delta.Text)
	case "thinking_delta":
		appendField(part.fields, "thinking", delta.Thinking)
	case "signature_delta":
		part.fields["signature"] = delta.Signature
	case "input_json_delta":
		part.input.WriteString(delta.PartialJSON)
	case "citations_delta":
		citations, _ := part.fields["citations"].([]any)
		part.fields["citations"] = append(citations, delta.Citation)
	}
}

func (a *assembler) stop(index int) {
	part, ok := a.parts[index]
	if !ok {
		return
	}
	delete(a.parts, index)
	if input := strings.TrimSpace(part.input.String()); input != "" {
		part.fields["input"] = json.RawMessage(input)
	}
	if raw, err := json.Marshal(part.fields); err == nil {
		a.done[index] = raw
	}
}

func (a *assembler) blocks() []ContentBlock {
	indexes := make([]int, 0, len(a.done))
	for index := range a.done {
		indexes = append(indexes, index)
	}
	sort.Ints(indexes)
	raw := make([]json.RawMessage, len(indexes))
	for i, index := range indexes {
		raw[i] = a.done[index]
	}
	return rawBlocks(raw)
}

func FinalText(blocks []ContentBlock) string {
	raw := make([]json.RawMessage, len(blocks))
	for i, block := range blocks {
		raw[i] = block.Raw
	}
	return finalText(raw)
}
