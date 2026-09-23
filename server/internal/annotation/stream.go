package annotation

import "strings"

type StepTracker struct {
	buf        strings.Builder
	pos        int
	arrayFound bool
	finished   bool
	inString   bool
	escaping   bool
	depth      int
	objStart   int
}

func (t *StepTracker) Feed(delta string) [][]byte {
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
		t.depth = 1
		t.pos = key + open + 1
	}

	var steps [][]byte
	for ; t.pos < len(s); t.pos++ {
		b := s[t.pos]
		if t.inString {
			switch {
			case t.escaping:
				t.escaping = false
			case b == '\\':
				t.escaping = true
			case b == '"':
				t.inString = false
			}
			continue
		}
		switch b {
		case '"':
			t.inString = true
		case '{', '[':
			if t.depth == 1 && b == '{' {
				t.objStart = t.pos
			}
			t.depth++
		case '}', ']':
			t.depth--
			if t.depth == 1 && b == '}' {
				steps = append(steps, []byte(s[t.objStart:t.pos+1]))
			}
			if t.depth == 0 {
				t.finished = true
				t.pos++
				return steps
			}
		}
	}
	return steps
}
