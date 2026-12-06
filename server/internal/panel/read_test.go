package panel

import "testing"

func TestReadRequestKeepsKnownLinksOnly(t *testing.T) {
	start := []byte(`{"type":"tool_use","name":"read_linked_pages"}`)
	pages, ok := ReadRequest("tool_use", start, `{"sources":["s1","s3","s9","s4"]}`, testSources())
	if !ok || len(pages) != 2 || pages[0].Title != "Refund policy" || pages[1].ID != "s4" {
		t.Fatalf("pages %v ok %v", pages, ok)
	}
	if _, ok := ReadRequest("tool_use", start, `{"sources":["s1"]}`, testSources()); ok {
		t.Fatal("reading this page again was allowed")
	}
	if _, ok := ReadRequest("server_tool_use", []byte(`{"name":"web_search"}`), `{"query":"x"}`, testSources()); ok {
		t.Fatal("a web search was taken as a read request")
	}
	if !IsPartKind("table") || IsPartKind("read") {
		t.Fatal("part kinds wrong")
	}
}
