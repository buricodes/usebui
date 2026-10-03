package ai

import (
	"bytes"
	"context"
	"encoding/json"
	"io"
	"log/slog"
	"net/http"
	"os"
	"path/filepath"
	"reflect"
	"strings"
	"testing"

	"server-bui/global"
	"server-bui/pkg/httpx"
	"server-bui/pkg/setting"
)

func TestMain(m *testing.M) {
	global.Logger = slog.New(slog.NewTextHandler(io.Discard, nil))
	os.Exit(m.Run())
}

const goldenSSE = `event: message_start
data: {"type":"message_start","message":{"usage":{"input_tokens":10,"cache_read_input_tokens":2,"cache_creation_input_tokens":3}}}

event: content_block_delta
data: {"type":"content_block_delta","index":0,"delta":{"type":"text_delta","text":"Hel"}}

event: content_block_delta
data: {"type":"content_block_delta","index":0,"delta":{"type":"text_delta","text":"lo"}}

event: message_delta
data: {"type":"message_delta","delta":{"stop_reason":"end_turn"},"usage":{"output_tokens":4}}

`

const goldenJSON = `{"content":[{"type":"text","text":"On it."}],"stop_reason":"end_turn","usage":{"input_tokens":5,"output_tokens":3}}`

type captured struct {
	Header map[string]string `json:"header"`
	Body   any               `json:"body"`
}

type captureTransport struct{ last *captured }

func (t *captureTransport) RoundTrip(req *http.Request) (*http.Response, error) {
	raw, _ := io.ReadAll(req.Body)
	var body any
	_ = json.Unmarshal(raw, &body)
	t.last = &captured{
		Header: map[string]string{
			"x-api-key":         req.Header.Get("x-api-key"),
			"anthropic-version": req.Header.Get("anthropic-version"),
			"content-type":      req.Header.Get("Content-Type"),
		},
		Body: body,
	}
	reply := goldenSSE
	if m, ok := body.(map[string]any); ok && m["stream"] == false {
		reply = goldenJSON
	}
	return &http.Response{StatusCode: http.StatusOK, Body: io.NopCloser(strings.NewReader(reply)), Header: http.Header{}}, nil
}

func capture(t *testing.T) *captureTransport {
	t.Helper()
	transport := &captureTransport{}
	previousDefault, previousHTTPX := http.DefaultTransport, httpx.Transport
	http.DefaultTransport, httpx.Transport = transport, transport
	t.Cleanup(func() { http.DefaultTransport, httpx.Transport = previousDefault, previousHTTPX })
	return transport
}

func checkGolden(t *testing.T, name string, got any) {
	t.Helper()
	path := filepath.Join("testdata", name+".json")
	gotJSON, _ := json.MarshalIndent(got, "", "  ")
	if os.Getenv("UPDATE_GOLDEN") == "1" {
		if err := os.WriteFile(path, append(gotJSON, '\n'), 0o644); err != nil {
			t.Fatal(err)
		}
		return
	}
	wantJSON, err := os.ReadFile(path)
	if err != nil {
		t.Fatalf("missing golden %s (run with UPDATE_GOLDEN=1): %v", path, err)
	}
	var want, have any
	_ = json.Unmarshal(wantJSON, &want)
	_ = json.Unmarshal(gotJSON, &have)
	if !reflect.DeepEqual(want, have) {
		t.Fatalf("%s changed:\nwant %s\ngot  %s", name, bytes.TrimSpace(wantJSON), gotJSON)
	}
}

type goldenResult struct {
	Request captured `json:"request"`
	Text    string   `json:"text"`
}

func anthropicSettings(effort string) setting.AnthropicSettings {
	return setting.AnthropicSettings{Model: "turn-model", MaxTokens: 100, Effort: effort, TimeoutSeconds: 30, MaxConcurrent: 1}
}

func annotateSettings() setting.AnnotateSettings {
	return setting.AnnotateSettings{Model: "reader", Effort: "low", DisableThinking: true, MaxTokens: 200, TimeoutSeconds: 30, MaxConcurrent: 1}
}

func TestTurnRequestIsUnchanged(t *testing.T) {
	transport := capture(t)
	var streamed strings.Builder
	text, err := NewClaudeAPIProvider("test", "key", anthropicSettings("high")).
		Complete(context.Background(), "SYSTEM", "prefix|rest", 7, json.RawMessage(`{"type":"object"}`), func(d string) { streamed.WriteString(d) })
	if err != nil {
		t.Fatal(err)
	}
	if streamed.String() != text {
		t.Fatalf("streamed %q but returned %q", streamed.String(), text)
	}
	checkGolden(t, "turn_request", goldenResult{Request: *transport.last, Text: text})
}

func TestFastRequestIsUnchanged(t *testing.T) {
	transport := capture(t)
	text, err := NewClaudeAPIProvider("test", "key", anthropicSettings("")).Complete(context.Background(), "SYSTEM", "message", 0, nil, nil)
	if err != nil {
		t.Fatal(err)
	}
	checkGolden(t, "fast_request", goldenResult{Request: *transport.last, Text: text})
}

func TestAcknowledgmentRequestIsUnchanged(t *testing.T) {
	transport := capture(t)
	service := NewAcknowledgmentService("key", "fast-model", setting.AcknowledgmentSettings{MaxTokens: 60, TimeoutSeconds: 8, MaxConcurrent: 1})
	text, _, err := service.Generate(context.Background(), "open my inbox")
	if err != nil {
		t.Fatal(err)
	}
	checkGolden(t, "ack_request", goldenResult{Request: *transport.last, Text: text})
}

func TestAnnotateRequestIsUnchanged(t *testing.T) {
	service := NewAnnotateService("key", annotateSettings())
	calls := map[string]AnnotateCall{
		"annotate_image_request": {Label: "reader", Model: "reader", System: "SYSTEM", Text: "question", Image: &AnnotateImage{Data: []byte("img"), MediaType: "image/png"}},
		"annotate_think_request": {Label: "explainer", Model: "explainer", System: "SYSTEM", Text: "question", Think: true},
	}
	for name, call := range calls {
		t.Run(name, func(t *testing.T) {
			transport := capture(t)
			text, err := service.Call(context.Background(), call, nil)
			if err != nil {
				t.Fatal(err)
			}
			checkGolden(t, name, goldenResult{Request: *transport.last, Text: text})
		})
	}
}
