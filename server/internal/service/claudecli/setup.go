package claudecli

import (
	"os"
	"os/exec"
	"path/filepath"
	"strings"
)

var droppedEnvPrefixes = []string{"ANTHROPIC_API_KEY=", "CLAUDECODE=", "CLAUDE_CODE_", "CLAUDE_CONFIG_DIR="}

func locate(configured string) string {
	home, _ := os.UserHomeDir()
	candidates := []string{
		expandHome(configured),
		filepath.Join(home, ".local", "bin", "claude"),
		"/opt/homebrew/bin/claude",
		"/usr/local/bin/claude",
	}
	if found, err := exec.LookPath("claude"); err == nil {
		candidates = append(candidates, found)
	}
	for _, candidate := range candidates {
		if isExecutable(candidate) {
			return candidate
		}
	}
	return ""
}

func isExecutable(path string) bool {
	if path == "" {
		return false
	}
	info, err := os.Stat(path)
	return err == nil && !info.IsDir() && info.Mode()&0o111 != 0
}

func expandHome(path string) string {
	if path != "~" && !strings.HasPrefix(path, "~/") {
		return path
	}
	home, err := os.UserHomeDir()
	if err != nil {
		return path
	}
	return filepath.Join(home, strings.TrimPrefix(path, "~"))
}

func environment(base []string, configDir string) []string {
	env := make([]string, 0, len(base)+1)
	for _, entry := range base {
		if !dropped(entry) {
			env = append(env, entry)
		}
	}
	if configDir != "" {
		env = append(env, "CLAUDE_CONFIG_DIR="+configDir)
	}
	return env
}

func dropped(entry string) bool {
	for _, prefix := range droppedEnvPrefixes {
		if strings.HasPrefix(entry, prefix) {
			return true
		}
	}
	return false
}

func workingDir() (string, error) {
	dir := filepath.Join(os.TempDir(), "server-bui-act")
	return dir, os.MkdirAll(dir, 0o700)
}

func arguments(system, model, effort string) []string {
	args := []string{
		"-p",
		"--input-format", "stream-json",
		"--output-format", "stream-json",
		"--include-partial-messages",
		"--verbose",
		"--no-session-persistence",
		"--system-prompt", system,
		"--tools", "",
		"--strict-mcp-config",
		"--model", model,
	}
	if effort != "" {
		args = append(args, "--effort", effort)
	}
	return args
}
