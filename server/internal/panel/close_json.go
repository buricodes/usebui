package panel

import (
	"encoding/json"
	"strings"
)

const maxCloseAttempts = 12

type openState struct {
	stack    []byte
	inString bool
	escaped  bool
}

func (st *openState) step(b byte) {
	if st.inString {
		switch {
		case st.escaped:
			st.escaped = false
		case b == '\\':
			st.escaped = true
		case b == '"':
			st.inString = false
		}
		return
	}
	switch b {
	case '"':
		st.inString = true
	case '{', '[':
		st.stack = append(st.stack, b)
	case '}', ']':
		if len(st.stack) > 0 {
			st.stack = st.stack[:len(st.stack)-1]
		}
	}
}

func closers(stack []byte) string {
	var b strings.Builder
	for i := len(stack) - 1; i >= 0; i-- {
		if stack[i] == '{' {
			b.WriteByte('}')
		} else {
			b.WriteByte(']')
		}
	}
	return b.String()
}

func closeOnce(partial string) string {
	var st openState
	for i := 0; i < len(partial); i++ {
		st.step(partial[i])
	}
	text := partial
	if st.inString {
		text = strings.TrimSuffix(text, `\`) + `"`
	}
	text = strings.TrimRight(text, " \n\r\t")
	text = strings.TrimSuffix(text, ",")
	return text + closers(st.stack)
}

func lastCut(partial string) int {
	return strings.LastIndexAny(partial, ",[{")
}

func CloseJSON(partial string) (string, bool) {
	text := partial
	for attempt := 0; attempt < maxCloseAttempts && text != ""; attempt++ {
		closed := closeOnce(text)
		if json.Valid([]byte(closed)) {
			return closed, true
		}
		cut := lastCut(text)
		if cut <= 0 {
			return "", false
		}
		if text[cut] == ',' {
			text = text[:cut]
		} else {
			text = text[:cut+1]
		}
	}
	return "", false
}
