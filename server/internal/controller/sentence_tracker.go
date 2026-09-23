package controller

import (
	"encoding/json"
	"strings"
)

var commonAbbreviations = map[string]bool{
	"mr": true, "mrs": true, "ms": true, "dr": true, "prof": true,
	"sr": true, "jr": true, "st": true, "mt": true, "vs": true,
	"etc": true, "inc": true, "ltd": true, "co": true, "approx": true,
}

func isLetter(b byte) bool {
	return (b >= 'a' && b <= 'z') || (b >= 'A' && b <= 'Z')
}

func isAbbreviation(buf string, periodIndex int) bool {
	end := periodIndex
	start := end
	for start > 0 && isLetter(buf[start-1]) {
		start--
	}
	word := buf[start:end]

	if len(word) == 1 {
		return true
	}
	return commonAbbreviations[strings.ToLower(word)]
}

func findSentenceBoundary(buf string) int {
	for i := 0; i < len(buf)-1; i++ {
		c := buf[i]
		if c != '.' && c != '!' && c != '?' && c != '\n' {
			continue
		}
		if c == '.' && isAbbreviation(buf, i) {
			continue
		}
		next := buf[i+1]
		if (next >= 'a' && next <= 'z') || (next >= '0' && next <= '9') {
			continue
		}
		return i + 1
	}
	return -1
}

func extractArrayValue(s, key string) (json.RawMessage, bool) {
	marker := `"` + key + `"`
	idx := strings.Index(s, marker)
	if idx == -1 {
		return nil, false
	}
	rest := s[idx+len(marker):]

	i := 0
	for i < len(rest) && (rest[i] == ' ' || rest[i] == '\t') {
		i++
	}
	if i >= len(rest) || rest[i] != ':' {
		return nil, false
	}
	i++
	for i < len(rest) && (rest[i] == ' ' || rest[i] == '\t') {
		i++
	}
	if i >= len(rest) || rest[i] != '[' {
		return nil, false
	}

	start := i
	depth := 0
	inString := false
	escaping := false
	for ; i < len(rest); i++ {
		c := rest[i]
		if inString {
			switch {
			case escaping:
				escaping = false
			case c == '\\':
				escaping = true
			case c == '"':
				inString = false
			}
			continue
		}
		switch c {
		case '"':
			inString = true
		case '[':
			depth++
		case ']':
			depth--
			if depth == 0 {
				return json.RawMessage(rest[start : i+1]), true
			}
		}
	}
	return nil, false
}

func jsonDepthAt(s string, pos int) int {
	depth := 0
	inString := false
	escaping := false
	for i := 0; i < pos && i < len(s); i++ {
		c := s[i]
		if inString {
			switch {
			case escaping:
				escaping = false
			case c == '\\':
				escaping = true
			case c == '"':
				inString = false
			}
			continue
		}
		switch c {
		case '"':
			inString = true
		case '{', '[':
			depth++
		case '}', ']':
			depth--
		}
	}
	return depth
}

func findTextValueStart(s string) (int, bool) {
	const key = `"text"`
	searchFrom := 0
	for {
		rel := strings.Index(s[searchFrom:], key)
		if rel == -1 {
			return 0, false
		}
		idx := searchFrom + rel
		rest := s[idx+len(key):]

		i := 0
		for i < len(rest) && (rest[i] == ' ' || rest[i] == '\t') {
			i++
		}
		if i < len(rest) && rest[i] == ':' && jsonDepthAt(s, idx) == 1 {
			i++
			for i < len(rest) && (rest[i] == ' ' || rest[i] == '\t') {
				i++
			}
			if i < len(rest) && rest[i] == '"' {
				i++
				return idx + len(key) + i, true
			}
		}

		searchFrom = idx + len(key)
	}
}

type sentenceTracker struct {
	sentenceCh chan<- string

	rawBuf   strings.Builder
	foundKey bool
	closed   bool

	pending  strings.Builder
	escaping bool

	blocksRaw   json.RawMessage
	blocksFound bool
}

func newSentenceTracker(ch chan<- string) *sentenceTracker {
	return &sentenceTracker{sentenceCh: ch}
}

func (t *sentenceTracker) onDelta(delta string) {
	t.rawBuf.WriteString(delta)
	if !t.blocksFound {
		if raw, ok := extractArrayValue(t.rawBuf.String(), "blocks"); ok {
			t.blocksRaw = raw
			t.blocksFound = true
		}
	}

	if t.closed {
		return
	}

	if !t.foundKey {
		start, ok := findTextValueStart(t.rawBuf.String())
		if !ok {
			return
		}
		t.foundKey = true
		t.processChars(t.rawBuf.String()[start:])
		return
	}

	t.processChars(delta)
}

func (t *sentenceTracker) Raw() string {
	return t.rawBuf.String()
}

func (t *sentenceTracker) Blocks() (json.RawMessage, bool) {
	return t.blocksRaw, t.blocksFound
}

func (t *sentenceTracker) processChars(s string) {
	for i := 0; i < len(s); i++ {
		if t.closed {
			return
		}
		c := s[i]

		if t.escaping {
			switch c {
			case '"':
				t.pending.WriteByte('"')
			case '\\':
				t.pending.WriteByte('\\')
			case 'n':
				t.pending.WriteByte('\n')
			case 't':
				t.pending.WriteByte('\t')
			case 'r':
				t.pending.WriteByte('\r')
			default:
				t.pending.WriteByte(c)
			}
			t.escaping = false
			continue
		}

		switch c {
		case '\\':
			t.escaping = true
		case '"':
			t.closed = true
		default:
			t.pending.WriteByte(c)
		}
	}

	t.emitReadySentences()
}

func (t *sentenceTracker) emitReadySentences() {
	for {
		buf := t.pending.String()
		idx := findSentenceBoundary(buf)
		if idx == -1 {
			return
		}

		sentence := strings.TrimSpace(buf[:idx])
		t.pending.Reset()
		t.pending.WriteString(buf[idx:])

		if sentence != "" {
			t.sentenceCh <- sentence
		}
	}
}

func (t *sentenceTracker) flush() {
	remaining := strings.TrimSpace(t.pending.String())
	t.pending.Reset()
	if remaining != "" {
		t.sentenceCh <- remaining
	}
}
