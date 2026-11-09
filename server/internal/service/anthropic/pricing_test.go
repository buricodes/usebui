package anthropic

import (
	"math"
	"testing"
)

func TestCostCountsCacheAndSearches(t *testing.T) {
	u := Usage{InputTokens: 1_000_000, CacheReadInputTokens: 1_000_000, OutputTokens: 100_000, ServerToolUse: &ServerToolUse{WebSearchRequests: 2}}
	got := costUSD("claude-sonnet-5", u)
	want := 2.00 + 0.20 + 1.00 + 0.02
	if math.Abs(got-want) > 1e-9 {
		t.Fatalf("cost %.4f, want %.4f", got, want)
	}
	if costUSD("unknown-model", u) != 0 {
		t.Fatal("an unknown model has no price")
	}
}
