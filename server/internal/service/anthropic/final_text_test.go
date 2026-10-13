package anthropic

import "testing"

func TestFinalTextKeepsOnlyWhatFollowsTheLastTool(t *testing.T) {
	blocks := []responseBlock{
		{Type: "text", Text: "I'll search for this."},
		{Type: "server_tool_use"},
		{Type: "web_search_tool_result"},
		{Type: "text", Text: "It lists two "},
		{Type: "text", Text: "Windows builds."},
	}
	if got := finalText(blocks); got != "It lists two Windows builds." {
		t.Fatalf("got %q", got)
	}
	if got := finalText([]responseBlock{{Type: "text", Text: "Hello."}}); got != "Hello." {
		t.Fatalf("plain reply changed: %q", got)
	}
}
