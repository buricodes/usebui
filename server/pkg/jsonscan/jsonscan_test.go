package jsonscan

import "testing"

func TestValueEnd(t *testing.T) {
	s := `{"a":"}]","b":[{"c":"\"{"}]} tail`
	if got := ValueEnd(s, 0); s[:got] != `{"a":"}]","b":[{"c":"\"{"}]}` {
		t.Fatalf("value end %d gives %q", got, s[:got])
	}
	if got := ValueEnd(`{"open":[`, 0); got != -1 {
		t.Fatalf("unfinished value end = %d, want -1", got)
	}
}
