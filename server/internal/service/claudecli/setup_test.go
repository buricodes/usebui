package claudecli

import (
	"slices"
	"testing"
)

func TestArgumentsNeverKeepASession(t *testing.T) {
	args := arguments("sys", "m", "low")
	if !slices.Contains(args, "--no-session-persistence") || slices.Contains(args, "--resume") || slices.Contains(args, "--session-id") {
		t.Fatalf("args: %v", args)
	}
	if !slices.Equal(args, arguments("sys", "m", "low")) {
		t.Fatal("the same call always gets the same args, so a warm process always fits")
	}
	if slices.Contains(arguments("sys", "m", ""), "--effort") {
		t.Fatal("no effort flag without an effort")
	}
}

func TestEnvironment(t *testing.T) {
	env := environment([]string{"PATH=/bin", "ANTHROPIC_API_KEY=x", "CLAUDECODE=1", "CLAUDE_CODE_ENTRYPOINT=cli", "CLAUDE_CONFIG_DIR=/old", "HOME=/h"}, "/park")
	want := []string{"PATH=/bin", "HOME=/h", "CLAUDE_CONFIG_DIR=/park"}
	if !slices.Equal(env, want) {
		t.Fatalf("env: %v", env)
	}
}
