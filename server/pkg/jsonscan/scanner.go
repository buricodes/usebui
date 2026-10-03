package jsonscan

type Scanner struct {
	inString bool
	escaping bool
	depth    int
}

func (s *Scanner) Step(b byte) (structural bool) {
	if s.inString {
		switch {
		case s.escaping:
			s.escaping = false
		case b == '\\':
			s.escaping = true
		case b == '"':
			s.inString = false
		}
		return false
	}
	switch b {
	case '"':
		s.inString = true
		return false
	case '{', '[':
		s.depth++
	case '}', ']':
		s.depth--
	}
	return true
}

func (s *Scanner) InString() bool {
	return s.inString
}

func (s *Scanner) Depth() int {
	return s.depth
}

func DepthAt(s string, pos int) int {
	var scanner Scanner
	for i := 0; i < pos && i < len(s); i++ {
		scanner.Step(s[i])
	}
	return scanner.Depth()
}

func ValueEnd(s string, start int) int {
	var scanner Scanner
	for i := start; i < len(s); i++ {
		if scanner.Step(s[i]) && scanner.Depth() == 0 {
			return i + 1
		}
	}
	return -1
}
