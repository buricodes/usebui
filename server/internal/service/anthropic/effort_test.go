package anthropic

import "testing"

func TestSupportsEffort(t *testing.T) {
	if SupportsEffort("claude-haiku-4-5") {
		t.Error("haiku 4.5 rejects effort")
	}
	if !SupportsEffort("claude-sonnet-5") {
		t.Error("sonnet 5 takes effort")
	}
}
