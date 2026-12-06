package anthropic

import (
	"encoding/json"
	"testing"
)

func rawOf(blocks ...string) []json.RawMessage {
	raw := make([]json.RawMessage, len(blocks))
	for i, block := range blocks {
		raw[i] = json.RawMessage(block)
	}
	return raw
}

func TestFinalTextKeepsOnlyWhatFollowsTheLastTool(t *testing.T) {
	blocks := rawOf(
		`{"type":"text","text":"I'll search for this."}`,
		`{"type":"server_tool_use"}`,
		`{"type":"web_search_tool_result"}`,
		`{"type":"text","text":"It lists two "}`,
		`{"type":"text","text":"Windows builds."}`,
	)
	if got := finalText(blocks); got != "It lists two Windows builds." {
		t.Fatalf("got %q", got)
	}
	if got := finalText(rawOf(`{"type":"text","text":"Hello."}`)); got != "Hello." {
		t.Fatalf("plain reply changed: %q", got)
	}
}

func TestRawBlocksReplayExactlyWithACacheBreakpoint(t *testing.T) {
	thinking := `{"type":"thinking","thinking":"hm","signature":"abc"}`
	blocks := rawBlocks(rawOf(thinking, `{"type":"tool_use","id":"t1","name":"update_plan","input":{}}`))
	if len(blocks) != 2 || blocks[1].Type != "tool_use" {
		t.Fatalf("blocks %+v", blocks)
	}
	plain, _ := json.Marshal(blocks[0])
	if string(plain) != thinking {
		t.Fatalf("thinking block changed: %s", plain)
	}
	blocks[1].CacheControl = Ephemeral
	cached, _ := json.Marshal(blocks[1])
	var fields map[string]any
	if json.Unmarshal(cached, &fields) != nil || fields["cache_control"] == nil || fields["id"] != "t1" {
		t.Fatalf("cache breakpoint not added: %s", cached)
	}
	result, _ := json.Marshal(ToolResult("t1", "Plan updated.", false))
	if string(result) != `{"type":"tool_result","tool_use_id":"t1","content":"Plan updated."}` {
		t.Fatalf("tool result %s", result)
	}
}
