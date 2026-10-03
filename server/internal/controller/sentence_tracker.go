package controller

import (
	"encoding/json"
	"strings"

	"server-bui/pkg/jsonscan"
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

func isSentenceMark(b byte) bool {
	return b == '.' || b == '!' || b == '?'
}

func hasWordChar(s string) bool {
	for i := 0; i < len(s); i++ {
		b := s[i]
		if isLetter(b) || (b >= '0' && b <= '9') || b >= 0x80 {
			return true
		}
	}
	return false
}

func findSentenceBoundary(buf string) int {
	for i := 0; i < len(buf)-1; i++ {
		c := buf[i]
		if c == '\n' {
			return i + 1
		}
		if !isSentenceMark(c) {
			continue
		}
		end := i + 1
		for end < len(buf) && isSentenceMark(buf[end]) {
			end++
		}
		if end == len(buf) {
			return -1
		}
		if c == '.' && end == i+1 && isAbbreviation(buf, i) {
			continue
		}
		after := end
		if c == '.' && end > i+1 {
			for after < len(buf) && buf[after] == ' ' {
				after++
			}
			if after == len(buf) {
				return -1
			}
		}
		next := buf[after]
		if (next >= 'a' && next <= 'z') || (next >= '0' && next <= '9') {
			i = end - 1
			continue
		}
		return end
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

	end := jsonscan.ValueEnd(rest, i)
	if end == -1 {
		return nil, false
	}
	return json.RawMessage(rest[i:end]), true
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
		if i < len(rest) && rest[i] == ':' && jsonscan.DepthAt(s, idx) == 1 {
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

	pending strings.Builder
	decoder jsonscan.StringDecoder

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
	t.decoder.Feed(s, &t.pending)
	t.closed = t.decoder.Closed()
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

		if hasWordChar(sentence) {
			t.sentenceCh <- sentence
		}
	}
}

func (t *sentenceTracker) flush() {
	remaining := strings.TrimSpace(t.pending.String())
	t.pending.Reset()
	if hasWordChar(remaining) {
		t.sentenceCh <- remaining
	}
}
