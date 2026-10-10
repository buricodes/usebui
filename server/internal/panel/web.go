package panel

import (
	"encoding/json"
	"fmt"
	"strings"

	"server-bui/internal/models"
)

const webFetchBeta = "web-fetch-2025-09-10"

type WebLimits struct {
	Searches    int
	Fetches     int
	FetchTokens int
}

func WebTools(limits WebLimits) ([]json.RawMessage, []string) {
	var tools []json.RawMessage
	var betas []string
	if limits.Searches > 0 {
		tools = append(tools, mustJSON(map[string]any{"type": "web_search_20250305", "name": "web_search", "max_uses": limits.Searches}))
	}
	if limits.Fetches > 0 {
		tools = append(tools, mustJSON(map[string]any{"type": "web_fetch_20250910", "name": "web_fetch", "max_uses": limits.Fetches, "max_content_tokens": limits.FetchTokens}))
		betas = append(betas, webFetchBeta)
	}
	return tools, betas
}

func mustJSON(value any) json.RawMessage {
	encoded, err := json.Marshal(value)
	if err != nil {
		panic(err)
	}
	return encoded
}

func WebActivity(blockType string, start json.RawMessage, input string) (string, bool) {
	if blockType != "server_tool_use" {
		return "", false
	}
	var head struct {
		Name string `json:"name"`
	}
	var args struct {
		Query string `json:"query"`
		URL   string `json:"url"`
	}
	if json.Unmarshal(start, &head) != nil || json.Unmarshal([]byte(input), &args) != nil {
		return "", false
	}
	switch {
	case head.Name == "web_search" && args.Query != "":
		return fmt.Sprintf("Searching the web for “%s”", args.Query), true
	case head.Name == "web_fetch" && args.URL != "":
		return "Reading " + hostOf(args.URL), true
	}
	return "", false
}

type webResult struct {
	Type    string `json:"type"`
	URL     string `json:"url"`
	Title   string `json:"title"`
	Content struct {
		Title string `json:"title"`
	} `json:"content"`
}

func (r webResult) link() (models.PageLink, bool) {
	title := r.Title
	if title == "" {
		title = r.Content.Title
	}
	if title == "" {
		title = hostOf(r.URL)
	}
	return models.PageLink{Text: title, Href: r.URL}, r.URL != ""
}

func WebResults(blockType string, start json.RawMessage) []models.PageLink {
	var block struct {
		Content json.RawMessage `json:"content"`
	}
	if json.Unmarshal(start, &block) != nil {
		return nil
	}
	var results []webResult
	switch blockType {
	case "web_search_tool_result":
		_ = json.Unmarshal(block.Content, &results)
	case "web_fetch_tool_result":
		var single webResult
		if json.Unmarshal(block.Content, &single) == nil {
			results = []webResult{single}
		}
	}
	var links []models.PageLink
	for _, result := range results {
		if link, ok := result.link(); ok && (result.Type == "web_search_result" || result.Type == "web_fetch_result") {
			links = append(links, link)
		}
	}
	return links
}

const WebRequestToolName = "request_web_search"

var webRequestTool = mustJSON(map[string]any{
	"name": WebRequestToolName,
	"description": "Ask for one web search when the goal needs something that is neither on this page, nor behind its links, nor in the conversation. " +
		"Give the exact search query and why the material cannot answer. Never call it to think, to test, or with a placeholder.",
	"input_schema": map[string]any{
		"type": "object",
		"properties": map[string]any{
			"query":  map[string]any{"type": "string"},
			"reason": map[string]any{"type": "string"},
		},
		"required": []string{"query", "reason"},
	},
})

var forcedSearch = mustJSON(map[string]any{"type": "tool", "name": "web_search"})

func WebRequestTool() json.RawMessage {
	return webRequestTool
}

func ForcedSearch() json.RawMessage {
	return forcedSearch
}

const minQueryWords = 2

func usableQuery(query string) bool {
	return len(strings.Fields(query)) >= minQueryWords
}

func WebRequest(blockType string, start json.RawMessage, input string) (string, bool) {
	var head struct {
		Name string `json:"name"`
	}
	var request struct {
		Query string `json:"query"`
	}
	if blockType != "tool_use" || json.Unmarshal(start, &head) != nil || head.Name != WebRequestToolName {
		return "", false
	}
	_ = json.Unmarshal([]byte(input), &request)
	query := strings.TrimSpace(request.Query)
	if !usableQuery(query) {
		query = ""
	}
	return query, true
}
