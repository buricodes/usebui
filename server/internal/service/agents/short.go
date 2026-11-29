package agents

import "strings"

const (
	shortReportChars = 400
	fullReportLine   = "The full report, with every pick, pictures and sources, comes with Bui Plus."
)

func shortReport(report string) string {
	var kept []string
	for _, part := range strings.Split(strings.TrimSpace(report), "\n\n") {
		part = strings.TrimSpace(part)
		if part == "" || strings.HasPrefix(part, "!") || strings.HasPrefix(part, "|") {
			continue
		}
		kept = append(kept, part)
		if !strings.HasPrefix(part, "#") {
			break
		}
	}
	text := strings.Join(kept, "\n\n")
	if runes := []rune(text); len(runes) > shortReportChars {
		text = strings.TrimSpace(string(runes[:shortReportChars])) + "…"
	}
	if text == "" {
		return fullReportLine
	}
	return text + "\n\n" + fullReportLine
}
