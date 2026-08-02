package utils

import (
	"bufio"
	"os"
	"strings"
)

// LoadDotEnv reads simple KEY=value lines from path into the process environment.
// Existing environment variables always win, a real `export` still overrides the file.
// Returns false if the file doesn't exist, that's expected and not an error.
func LoadDotEnv(path string) bool {
	file, err := os.Open(path)
	if err != nil {
		return false
	}
	defer file.Close()

	scanner := bufio.NewScanner(file)
	for scanner.Scan() {
		line := strings.TrimSpace(scanner.Text())
		if line == "" || strings.HasPrefix(line, "#") {
			continue
		}

		key, value, ok := strings.Cut(line, "=")
		if !ok {
			continue
		}
		key = strings.TrimSpace(key)
		value = strings.Trim(strings.TrimSpace(value), `"'`)

		if _, exists := os.LookupEnv(key); !exists {
			os.Setenv(key, value)
		}
	}

	return true
}
