package panel

import (
	"reflect"
	"testing"
)

func readAll(deltas ...string) []string {
	var reader ObjectReader
	var got []string
	for _, delta := range deltas {
		got = append(got, reader.Feed(delta)...)
	}
	return append(got, reader.Rest()...)
}

func TestObjectReaderFindsObjectsInAnyLayout(t *testing.T) {
	cases := map[string][]string{
		"json lines":          {"{\"kind\":\"hea", "ding\",\"text\":\"a {b}\"}\n{\"kind\":\"list\"}\n"},
		"array with commas":   {"```json\n[\n  {\"kind\":\"heading\",\"text\":\"a {b}\"},\n", "  {\"kind\":\"list\"}\n]\n```"},
		"pretty printed":      {"{\n  \"kind\": \"heading\",\n  \"text\": \"a {b}\"\n}\n{\n  \"kind\": \"list\"\n}"},
		"prose between parts": {"Here you go: {\"kind\":\"heading\",\"text\":\"a {b}\"} and {\"kind\":\"list\"}"},
	}
	for name, deltas := range cases {
		got := readAll(deltas...)
		if len(got) != 2 || !reflect.DeepEqual(got[1][len(got[1])-1:], "}") {
			t.Errorf("%s: got %q", name, got)
		}
	}
}

func TestObjectReaderReturnsAnUnfinishedObjectAtTheEnd(t *testing.T) {
	got := readAll(`{"kind":"heading"}{"kind":"li`)
	if len(got) != 2 || got[1] != `{"kind":"li` {
		t.Fatalf("got %q", got)
	}
}
