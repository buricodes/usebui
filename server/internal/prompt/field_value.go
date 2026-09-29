package prompt

import (
	"fmt"
	"sort"
	"strings"
)

const FieldValuePromptVersion = "v3"

const FieldValueSystemInstruction = `You write the exact text Bui types into one form field while carrying out a task for the user.

You get the task's goal, the user's own words, sometimes the pieces of text the task needs (already written from
the user's words), and the field: its label, placeholder and kind.

Reply with only the text to type into that field. No quotes, no explanation, no greeting.

- If one of the pieces of text the task needs belongs in this field, reply with it exactly.
- If the user gave the text (a message, a name, an address), use their wording exactly. Leave out filler such as
  "uh", "can you" or "for me".
- If the field needs a search query, write the shortest query that finds what the goal is looking for.
- If the goal needs text the user did not give, compose it only when the goal makes clear what it should say
  (for example a short, polite reply to accept a meeting). Keep it brief and in the user's voice.
- If the user asked Bui to fill the details in itself (for example "fill in the appropriate details, do it
  yourself"), write a short, sensible value that fits the field's label and the goal. Keep it plain and factual,
  and never invent anything alarming or serious, such as an injury, an incident or a safeguarding concern.
- If you cannot tell what belongs in the field, reply with exactly NONE.`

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
