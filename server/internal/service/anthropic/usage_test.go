package anthropic

import "testing"

func TestUsageMergeKeepsFinalTotals(t *testing.T) {
	start := Usage{InputTokens: 1165, CacheReadInputTokens: 5239, OutputTokens: 1}
	final := Usage{InputTokens: 1172, CacheCreationInputTokens: 6587, CacheReadInputTokens: 10478, OutputTokens: 870, ServerToolUse: &ServerToolUse{WebSearchRequests: 1}}
	got := start.merge(final)
	if got.InputTokens != 1172 || got.CacheCreationInputTokens != 6587 || got.CacheReadInputTokens != 10478 || got.OutputTokens != 870 || got.searches() != 1 {
		t.Fatalf("merged usage %+v", got)
	}
}
