package anthropic

import (
	"encoding/json"
	"testing"
)

func feed(t *testing.T, run *streamRun, events ...string) {
	t.Helper()
	for _, data := range events {
		var event streamEvent
		if err := json.Unmarshal([]byte(data), &event); err != nil {
			t.Fatalf("bad event %s: %v", data, err)
		}
		if err := run.handle(event); err != nil {
			t.Fatalf("handle %s: %v", data, err)
		}
	}
}

func TestStreamedBlocksMatchTheFinishedMessage(t *testing.T) {
	var seen []Block
	run := newStreamRun(nil, func(block Block) { seen = append(seen, block) })
	feed(t, run,
		`{"type":"content_block_start","index":0,"content_block":{"type":"thinking","thinking":"","signature":""}}`,
		`{"type":"content_block_delta","index":0,"delta":{"type":"thinking_delta","thinking":"Look up "}}`,
		`{"type":"content_block_delta","index":0,"delta":{"type":"thinking_delta","thinking":"fees."}}`,
		`{"type":"content_block_delta","index":0,"delta":{"type":"signature_delta","signature":"sig"}}`,
		`{"type":"content_block_stop","index":0}`,
		`{"type":"content_block_start","index":1,"content_block":{"type":"server_tool_use","id":"s1","name":"web_search","input":{}}}`,
		`{"type":"content_block_delta","index":1,"delta":{"type":"input_json_delta","partial_json":"{\"query\":"}}`,
		`{"type":"content_block_delta","index":1,"delta":{"type":"input_json_delta","partial_json":"\"dodo fees\"}"}}`,
		`{"type":"content_block_stop","index":1}`,
		`{"type":"content_block_start","index":2,"content_block":{"type":"web_search_tool_result","tool_use_id":"s1","content":[{"type":"web_search_result","url":"https://dodopayments.com","title":"Dodo","encrypted_content":"x","page_age":null}]}}`,
		`{"type":"content_block_stop","index":2}`,
		`{"type":"content_block_start","index":3,"content_block":{"type":"text","text":""}}`,
		`{"type":"content_block_delta","index":3,"delta":{"type":"text_delta","text":"Dodo takes 4%"}}`,
		`{"type":"content_block_delta","index":3,"delta":{"type":"citations_delta","citation":{"type":"web_search_result_location","url":"https://dodopayments.com","cited_text":"4%"}}}`,
		`{"type":"content_block_delta","index":3,"delta":{"type":"text_delta","text":" plus 40c."}}`,
		`{"type":"content_block_stop","index":3}`,
		`{"type":"content_block_start","index":4,"content_block":{"type":"tool_use","id":"t1","name":"update_plan","input":{}}}`,
		`{"type":"content_block_stop","index":4}`,
	)
	want := []string{
		`{"signature":"sig","thinking":"Look up fees.","type":"thinking"}`,
		`{"id":"s1","input":{"query":"dodo fees"},"name":"web_search","type":"server_tool_use"}`,
		`{"content":[{"encrypted_content":"x","page_age":null,"title":"Dodo","type":"web_search_result","url":"https://dodopayments.com"}],"tool_use_id":"s1","type":"web_search_tool_result"}`,
		`{"citations":[{"type":"web_search_result_location","url":"https://dodopayments.com","cited_text":"4%"}],"text":"Dodo takes 4% plus 40c.","type":"text"}`,
		`{"id":"t1","input":{},"name":"update_plan","type":"tool_use"}`,
	}
	blocks := run.parts.blocks()
	if len(blocks) != len(want) {
		t.Fatalf("got %d blocks, want %d", len(blocks), len(want))
	}
	for i, block := range blocks {
		if got := string(block.Raw); got != want[i] {
			t.Fatalf("block %d\n got %s\nwant %s", i, got, want[i])
		}
	}
	if FinalText(blocks[:4]) != "Dodo takes 4% plus 40c." {
		t.Fatalf("final text %q", FinalText(blocks[:4]))
	}
	if len(seen) != 4 || seen[1].Type != "server_tool_use" || seen[1].Input != `{"query":"dodo fees"}` {
		t.Fatalf("block callbacks %+v", seen)
	}
}
