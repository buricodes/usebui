package anthropic

import (
	"math"
	"testing"
)

func TestCostCountsCacheAndSearches(t *testing.T) {
	u := Usage{InputTokens: 1_000_000, CacheReadInputTokens: 1_000_000, OutputTokens: 100_000, ServerToolUse: &ServerToolUse{WebSearchRequests: 2}}
	got := CostUSD("claude-sonnet-5", u)
	want := 2.00 + 0.20 + 1.00 + 0.02
	if math.Abs(got-want) > 1e-9 {
		t.Fatalf("cost %.4f, want %.4f", got, want)
	}
	if CostUSD("unknown-model", u) != 0 {
		t.Fatal("an unknown model has no price")
	}
}

func TestTheNewestModelsReadTheCacheAtTheirOwnPrice(t *testing.T) {
	u := Usage{CacheReadInputTokens: 1_000_000}
	if got := CostUSD("claude-sonnet-5-5", u); math.Abs(got-0.10) > 1e-9 {
		t.Fatalf("sonnet 5.5 cache read %.4f, want 0.10", got)
	}
	if got := CostUSD("claude-opus-5-5", u); math.Abs(got-0.20) > 1e-9 {
		t.Fatalf("opus 5.5 cache read %.4f, want 0.20", got)
	}
}

func TestAnHourLongCacheWriteCostsTwiceTheInputPrice(t *testing.T) {
	u := Usage{CacheCreationInputTokens: 1_000_000, CacheCreation: &CacheCreation{OneHour: 1_000_000}}
	if got := CostUSD("claude-sonnet-5-5", u); math.Abs(got-4.00) > 1e-9 {
		t.Fatalf("hour write %.4f, want 4.00", got)
	}
}
