package turn

import (
	"regexp"
	"strings"
)

var (
	pointerTag = regexp.MustCompile(`\s*\[(#\d+(?:\s*,\s*#\d+)*)\]`)
	refInTag   = regexp.MustCompile(`#\d+`)
	extraSpace = regexp.MustCompile(` {2,}`)
)

func splitPointers(written string) (string, []string) {
	var refs []string
	for _, tag := range pointerTag.FindAllStringSubmatch(written, -1) {
		refs = append(refs, refInTag.FindAllString(tag[1], -1)...)
	}
	spoken := pointerTag.ReplaceAllString(written, "")
	return strings.TrimSpace(extraSpace.ReplaceAllString(spoken, " ")), refs
}
