package panel

import (
	"strings"

	"server-bui/pkg/jsonscan"
)

type ObjectReader struct {
	scanner  jsonscan.Scanner
	current  strings.Builder
	inObject bool
}

func (or *ObjectReader) Feed(delta string) []string {
	var done []string
	for i := 0; i < len(delta); i++ {
		if object, ok := or.step(delta[i]); ok {
			done = append(done, object)
		}
	}
	return done
}

func (or *ObjectReader) step(b byte) (string, bool) {
	if !or.inObject {
		if b != '{' {
			return "", false
		}
		or.inObject = true
		or.scanner = jsonscan.Scanner{}
		or.current.Reset()
	}
	or.current.WriteByte(b)
	if or.scanner.Step(b) && or.scanner.Depth() == 0 {
		or.inObject = false
		return or.current.String(), true
	}
	return "", false
}

func (or *ObjectReader) Rest() []string {
	if !or.inObject || strings.TrimSpace(or.current.String()) == "" {
		return nil
	}
	or.inObject = false
	return []string{or.current.String()}
}

func (or *ObjectReader) Pending() string {
	if !or.inObject {
		return ""
	}
	return or.current.String()
}
