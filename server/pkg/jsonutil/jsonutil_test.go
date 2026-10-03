package jsonutil

import (
	"encoding/json"
	"errors"
	"testing"
)

func TestExtractJSON(t *testing.T) {
	cases := map[string]string{
		"Sure! {\"type\":\"reply\"} hope that helps": `{"type":"reply"}`,
		"```json\n{\"a\":{\"b\":1}}\n```":            `{"a":{"b":1}}`,
		"no json here":                               "",
	}
	for in, want := range cases {
		if got := string(ExtractJSON(in)); got != want {
			t.Errorf("ExtractJSON(%q) = %q, want %q", in, got, want)
		}
	}
}

func TestRepairUnescapedQuotes(t *testing.T) {
	in := []byte(`{"text":"She said "hi" to me","type":"reply"}`)
	var out map[string]string
	if err := json.Unmarshal(RepairUnescapedQuotes(in), &out); err != nil {
		t.Fatalf("still invalid: %v", err)
	}
	if out["text"] != `She said "hi" to me` || out["type"] != "reply" {
		t.Errorf("got %v", out)
	}
	valid := []byte(`{"text":"fine \"quoted\" text"}`)
	if string(RepairUnescapedQuotes(valid)) != string(valid) {
		t.Errorf("changed already valid JSON")
	}
}

func TestRepairPrematureClose(t *testing.T) {
	in := []byte(`{"type":"reply","text":"Hi"}, "summary":"greeted"}`)
	var out map[string]string
	if err := json.Unmarshal(RepairPrematureClose(in), &out); err != nil {
		t.Fatalf("still invalid: %v", err)
	}
	if out["summary"] != "greeted" || out["text"] != "Hi" {
		t.Errorf("got %v", out)
	}
}

func TestExtractFirstObject(t *testing.T) {
	in := `{"type":"reply","text":"a } inside"} {"type":"second"}`
	if got := string(ExtractFirstObject(in)); got != `{"type":"reply","text":"a } inside"}` {
		t.Errorf("got %q", got)
	}
	if ExtractFirstObject(`{"unclosed":`) != nil {
		t.Errorf("expected nil for an unclosed object")
	}
}

func TestDecodeLenient(t *testing.T) {
	type reply struct {
		Type string `json:"type"`
		Text string `json:"text"`
	}
	cases := map[string]reply{
		`{"type":"reply","text":"hi"}`:                     {Type: "reply", Text: "hi"},
		`Sure! {"type":"reply","text":"he said "no""}`:     {Type: "reply", Text: `he said "no"`},
		`{"type":"reply","text":"hi"}, "extra":true}`:      {Type: "reply", Text: "hi"},
		`{"type":"reply","text":"a"} trailing {"type":"x"`: {Type: "reply", Text: "a"},
	}
	for in, want := range cases {
		var got reply
		if err := DecodeLenient(in, &got); err != nil || got != want {
			t.Errorf("DecodeLenient(%q) = %+v, %v; want %+v", in, got, err, want)
		}
	}
	var none reply
	if err := DecodeLenient("plain words, no braces", &none); !errors.Is(err, ErrNoJSON) {
		t.Errorf("got %v, want ErrNoJSON", err)
	}
	if err := DecodeLenient(`{"type": }`, &none); err == nil || errors.Is(err, ErrNoJSON) {
		t.Errorf("broken JSON should be a decode error, got %v", err)
	}
}
