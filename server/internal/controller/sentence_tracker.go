package controller

import "strings"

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

func findTextValueStart(s string) (int, bool) {
	const key = `"text"`
	idx := strings.Index(s, key)
	if idx == -1 {
		return 0, false
	}
	rest := s[idx+len(key):]

	i := 0
	for i < len(rest) && (rest[i] == ' ' || rest[i] == '\t') {
		i++
	}
	if i >= len(rest) || rest[i] != ':' {
		return 0, false
	}
	i++
	for i < len(rest) && (rest[i] == ' ' || rest[i] == '\t') {
		i++
	}
	if i >= len(rest) || rest[i] != '"' {
		return 0, false
	}
	i++

	return idx + len(key) + i, true
}

type sentenceTracker struct {
	sentenceCh chan<- string

	rawBuf   strings.Builder
	foundKey bool
	closed   bool

	pending  strings.Builder
	escaping bool
}

func newSentenceTracker(ch chan<- string) *sentenceTracker {
	return &sentenceTracker{sentenceCh: ch}
}

func (t *sentenceTracker) onDelta(delta string) {
	if t.closed {
		return
	}

	if !t.foundKey {
		t.rawBuf.WriteString(delta)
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
