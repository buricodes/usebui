package panel

import (
	"strings"
	"testing"
)

func TestWebToolsFollowLimits(t *testing.T) {
	tools, betas := WebTools(WebLimits{Searches: 2})
	if len(tools) != 1 || len(betas) != 0 || !strings.Contains(string(tools[0]), `"max_uses":2`) {
		t.Fatalf("search only: %s %v", tools, betas)
	}
	tools, betas = WebTools(WebLimits{Searches: 2, Fetches: 1, FetchTokens: 6000})
	if len(tools) != 2 || len(betas) != 1 {
		t.Fatalf("search and fetch: %s %v", tools, betas)
	}
	if tools, _ := WebTools(WebLimits{}); len(tools) != 0 {
		t.Fatal("tools without limits")
	}
}

func TestWebActivityAndResults(t *testing.T) {
	text, ok := WebActivity("server_tool_use", []byte(`{"name":"web_search"}`), `{"query":"heat pump grant"}`)
	if !ok || text != "Searching the web for “heat pump grant”" {
		t.Fatalf("activity: %q", text)
	}
	if text, _ := WebActivity("server_tool_use", []byte(`{"name":"web_fetch"}`), `{"url":"https://www.gov.uk/x"}`); text != "Reading gov.uk" {
		t.Fatalf("fetch activity: %q", text)
	}
	links := WebResults("web_search_tool_result", []byte(`{"content":[{"type":"web_search_result","url":"https://a.test/1","title":"A","encrypted_content":"x"},{"type":"web_search_result","url":"https://b.test/2","title":"B"}]}`))
	if len(links) != 2 || links[1].Text != "B" {
		t.Fatalf("search results: %v", links)
	}
	links = WebResults("web_fetch_tool_result", []byte(`{"content":{"type":"web_fetch_result","url":"https://c.test/","content":{"title":"C page"}}}`))
	if len(links) != 1 || links[0].Text != "C page" {
		t.Fatalf("fetch result: %v", links)
	}
	if links := WebResults("web_search_tool_result", []byte(`{"content":{"type":"web_search_tool_result_error","error_code":"max_uses_exceeded"}}`)); len(links) != 0 {
		t.Fatalf("error parsed as results: %v", links)
	}
}

func TestWebRequestTakesRealQueriesOnly(t *testing.T) {
	start := []byte(`{"type":"tool_use","name":"request_web_search"}`)
	if query, ok := WebRequest("tool_use", start, `{"query":"Scotland heat pump grant 2026","reason":"not on the page"}`); !ok || query != "Scotland heat pump grant 2026" {
		t.Fatalf("real query: %q %v", query, ok)
	}
	if query, ok := WebRequest("tool_use", start, `{"query":"placeholder","reason":"x"}`); !ok || query != "" {
		t.Fatalf("junk query kept: %q %v", query, ok)
	}
	if _, ok := WebRequest("tool_use", []byte(`{"name":"read_linked_pages"}`), `{}`); ok {
		t.Fatal("another tool taken as a web request")
	}
}
