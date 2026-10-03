package prompt

import (
	"fmt"
	"sort"
	"strings"
)

const FieldValuePromptVersion = "v3"

var FieldValueSystemInstruction = text("field_value.md")

type FieldValueInput struct {
	Goal        string
	UserWords   string
	FieldLabel  string
	Placeholder string
	FieldKind   string
	Values      map[string]string
}

func ComposeFieldValueMessage(in FieldValueInput) string {
	lines := []string{fmt.Sprintf("Goal: %s", in.Goal)}
	if in.UserWords != "" {
		lines = append(lines, fmt.Sprintf("The user's own words: %q", in.UserWords))
	}
	if len(in.Values) > 0 {
		names := make([]string, 0, len(in.Values))
		for name := range in.Values {
			names = append(names, name)
		}
		sort.Strings(names)
		lines = append(lines, "Pieces of text the task needs:")
		for _, name := range names {
			lines = append(lines, fmt.Sprintf("- %s: %q", name, in.Values[name]))
		}
	}
	lines = append(lines, fmt.Sprintf("Field label: %q", in.FieldLabel))
	if in.Placeholder != "" {
		lines = append(lines, fmt.Sprintf("Field placeholder: %q", in.Placeholder))
	}
	if in.FieldKind != "" {
		lines = append(lines, fmt.Sprintf("Field kind: %s", in.FieldKind))
	}
	return strings.Join(lines, "\n")
}
