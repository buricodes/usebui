package panel

import (
	"encoding/json"
	"regexp"
)

var (
	dashRange = regexp.MustCompile(`(\d)\s*[–—]\s*(\d)`)
	dashAside = regexp.MustCompile(`\s*[–—]\s*`)
)

func plainDashes(part json.RawMessage) json.RawMessage {
	text := dashRange.ReplaceAllString(string(part), "$1 to $2")
	return json.RawMessage(dashAside.ReplaceAllString(text, ", "))
}
