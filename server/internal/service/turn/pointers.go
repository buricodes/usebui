package turn

import (
	"regexp"
	"strings"

	"server-bui/internal/models"
)

var (
	pointerTag = regexp.MustCompile(`\s*\[(#\d+(?:\s*,\s*#\d+)*)\]`)
	refInTag   = regexp.MustCompile(`#\d+`)
	extraSpace = regexp.MustCompile(` {2,}`)
	keysTag    = regexp.MustCompile(`\s*\[keys:\s*(talk|point|panel|close)\]`)
)

func splitPointers(written string) (string, []string) {
	var refs []string
	for _, tag := range pointerTag.FindAllStringSubmatch(written, -1) {
		refs = append(refs, refInTag.FindAllString(tag[1], -1)...)
	}
	return withoutTags(pointerTag, written), refs
}

func splitShortcuts(written string) (string, []models.Shortcut) {
	var keys []models.Shortcut
	for _, tag := range keysTag.FindAllStringSubmatch(written, -1) {
		keys = append(keys, models.Shortcut(tag[1]))
	}
	return withoutTags(keysTag, written), keys
}

func withoutTags(tag *regexp.Regexp, written string) string {
	return strings.TrimSpace(extraSpace.ReplaceAllString(tag.ReplaceAllString(written, ""), " "))
}
