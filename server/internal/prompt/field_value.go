package prompt

import (
	"fmt"
	"sort"
	"strconv"
	"strings"

	"server-bui/internal/models"
)

const FieldValuePromptVersion = "v5"

var FieldValueSystemInstruction = text("field_value.md")

type FieldValueInput struct {
	Goal        string
	UserWords   string
	FieldLabel  string
	Placeholder string
	FieldKind   string
	Values      map[string]string
	Options     []string
	Range       *models.SliderRange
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
	if len(in.Options) > 0 {
		quoted := make([]string, len(in.Options))
		for i, option := range in.Options {
			quoted[i] = fmt.Sprintf("%q", option)
		}
		lines = append(lines, "The field is a list to choose from. Its options: "+strings.Join(quoted, ", "))
	}
	if in.Range != nil {
		lines = append(lines, describeSlider(*in.Range))
	}
	return strings.Join(lines, "\n")
}

func describeSlider(r models.SliderRange) string {
	now := strconv.FormatFloat(r.Now, 'f', -1, 64)
	if r.Text != "" {
		now += fmt.Sprintf(" (%q)", r.Text)
	}
	return fmt.Sprintf("The field is a slider from %s to %s, now at %s.",
		strconv.FormatFloat(r.Min, 'f', -1, 64), strconv.FormatFloat(r.Max, 'f', -1, 64), now)
}
