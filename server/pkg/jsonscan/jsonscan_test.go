package jsonscan

import (
	"encoding/json"
	"strings"
	"testing"
)

func TestDepthAndValueEnd(t *testing.T) {
	s := `{"a":"}]","b":[{"c":"\"{"}]} tail`
	if got := DepthAt(s, 6); got != 1 {
		t.Fatalf("depth inside the first string = %d, want 1", got)
	}
	if got := ValueEnd(s, 0); s[:got] != `{"a":"}]","b":[{"c":"\"{"}]}` {
		t.Fatalf("value end %d gives %q", got, s[:got])
	}
	if got := ValueEnd(`{"open":[`, 0); got != -1 {
		t.Fatalf("unfinished value end = %d, want -1", got)
	}
}

func decodeInChunks(raw string, chunk int) (string, bool) {
	var decoder StringDecoder
	var out strings.Builder
	for start := 0; start < len(raw); start += chunk {
		decoder.Feed(raw[start:min(start+chunk, len(raw))], &out)
	}
	return out.String(), decoder.Closed()
}

func TestStringDecoderMatchesEncodingJSON(t *testing.T) {
	values := []string{
		`plain text`,
		`quote \" back \\ slash \/ newline \n tab \t cr \r`,
		`it’s café`,
		`emoji 😀 done`,
		`form \b \f`,
	}
	for _, value := range values {
		var want string
		if err := json.Unmarshal([]byte(`"`+value+`"`), &want); err != nil {
			t.Fatalf("bad case %q: %v", value, err)
		}
		raw := value + `", "next": 1`
		for chunk := 1; chunk <= len(raw); chunk++ {
			got, closed := decodeInChunks(raw, chunk)
			if got != want || !closed {
				t.Fatalf("chunk %d of %q: got %q closed=%v, want %q", chunk, value, got, closed, want)
			}
		}
	}
}

func TestStringDecoderKeepsBadEscapes(t *testing.T) {
	got, _ := decodeInChunks(`bad \uZZZZ end"`, 3)
	if got != `bad \uZZZZ end` {
		t.Fatalf("got %q", got)
	}
}
