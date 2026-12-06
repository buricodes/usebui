package annotation

import (
	"strings"

	"server-bui/pkg/jsonscan"
)

type stepTracker struct {
	buf        strings.Builder
	pos        int
	arrayFound bool
	finished   bool
	scanner    jsonscan.Scanner
	objStart   int
}

func (t *stepTracker) Feed(delta string) [][]byte {
	t.buf.WriteString(delta)
	if t.finished {
		return nil
	}
	s := t.buf.String()

	if !t.arrayFound {
		key := strings.Index(s, `"steps"`)
		if key == -1 {
			return nil
		}
		open := strings.IndexByte(s[key:], '[')
		if open == -1 {
			return nil
		}
		t.arrayFound = true
		t.pos = key + open
	}

	var steps [][]byte
	for ; t.pos < len(s); t.pos++ {
		b := s[t.pos]
		if !t.scanner.Step(b) {
			continue
		}
		depth := t.scanner.Depth()
		switch {
		case b == '{' && depth == 2:
			t.objStart = t.pos
		case b == '}' && depth == 1:
			steps = append(steps, []byte(s[t.objStart:t.pos+1]))
		case depth == 0:
			t.finished = true
			t.pos++
			return steps
		}
	}
	return steps
}
