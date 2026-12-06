package panel

import (
	"encoding/json"
	"testing"
)

func TestCloseJSON(t *testing.T) {
	cases := map[string]string{
		`{"kind":"paragraph","text":"Hello wor`:             `{"kind":"paragraph","text":"Hello wor"}`,
		`{"kind":"list","items":["one","tw`:                 `{"kind":"list","items":["one","tw"]}`,
		`{"kind":"list","items":["one",`:                    `{"kind":"list","items":["one"]}`,
		`{"kind":"table","columns":["A"],"rows":[["1"],["2`: `{"kind":"table","columns":["A"],"rows":[["1"],["2"]]}`,
		`{"kind":"paragraph","text":"ok","lea`:              `{"kind":"paragraph","text":"ok"}`,
		`{"kind":"paragraph","text":"ok","lead":`:           `{"kind":"paragraph","text":"ok"}`,
		`{"kind":"paragraph","text":"a \"quote\`:            `{"kind":"paragraph","text":"a \"quote"}`,
	}
	for in, want := range cases {
		got, ok := CloseJSON(in)
		if !ok || got != want {
			t.Errorf("CloseJSON(%s) = %s, %v; want %s", in, got, ok, want)
		}
		if ok && !json.Valid([]byte(got)) {
			t.Errorf("invalid result %s", got)
		}
	}
}
