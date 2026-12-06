package panel

import "regexp"

var citeTag = regexp.MustCompile(`</?cite\b[^>]*>`)

func withoutCiteTags(text string) string {
	return citeTag.ReplaceAllString(text, "")
}
