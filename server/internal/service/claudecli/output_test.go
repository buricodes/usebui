package claudecli

import (
	"strings"
	"testing"
	"time"
)

func TestOutputReader(t *testing.T) {
	var streamed strings.Builder
	reader := newOutputReader(time.Now(), func(text string) { streamed.WriteString(text) })
	for _, line := range []string{
		`{"type":"system","subtype":"init"}`,
		`{"type":"stream_event","event":{"type":"content_block_delta","delta":{"type":"text_delta","text":"{\"say\":"}}}`,
		`{"type":"stream_event","event":{"type":"content_block_delta","delta":{"type":"thinking_delta","thinking":"x"}}}`,
		`not json`,
		`{"type":"stream_event","event":{"type":"content_block_delta","delta":{"type":"text_delta","text":"\"Hi\"}"}}}`,
		`{"type":"result","is_error":false,"result":"{\"say\":\"Hi\"}","usage":{"input_tokens":5,"output_tokens":7}}`,
	} {
		reader.line([]byte(line))
	}
	if streamed.String() != `{"say":"Hi"}` || reader.firstTokenMs < 0 || reader.usage.OutputTokens != 7 || !reader.finished {
		t.Fatalf("streamed %q, reader %+v", streamed.String(), reader.usage)
	}
	fallback := newOutputReader(time.Now(), nil)
	fallback.line([]byte(`{"type":"result","is_error":false,"result":"{\"done\":\"\"}"}`))
	if fallback.text.String() != `{"done":""}` {
		t.Fatalf("result fallback: %q", fallback.text.String())
	}
	failed := newOutputReader(time.Now(), nil)
	failed.line([]byte(`{"type":"result","is_error":true,"subtype":"error_during_execution"}`))
	if failed.failure != "error_during_execution" {
		t.Fatalf("failure: %q", failed.failure)
	}
}
