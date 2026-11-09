package turn

import (
	"encoding/json"
	"fmt"
	"net/url"
	"regexp"
	"strings"

	"server-bui/pkg/jsonscan"
	"server-bui/pkg/utils"

	"server-bui/internal/models"
)

const (
	maxDiscoverSynonyms = 5
	maxResearchRefs     = 3
)

var (
	topLevelTypeRe  = stringFieldRe("type")
	topLevelGoalRe  = stringFieldRe("goal")
	topLevelTextRe  = stringFieldRe("text")
	firstTopLevelRe = regexp.MustCompile(`^\s*\{\s*"([^"\\]*)"`)
)

func stringFieldRe(key string) *regexp.Regexp {
	return regexp.MustCompile(`"` + key + `"\s*:\s*("(?:[^"\\]|\\.)*")`)
}

func topLevelString(raw string, re *regexp.Regexp) (string, bool) {
	for _, m := range re.FindAllStringSubmatchIndex(raw, -1) {
		if jsonscan.DepthAt(raw, m[0]) != 1 {
			continue
		}
		var value string
		if err := json.Unmarshal([]byte(raw[m[2]:m[3]]), &value); err != nil {
			return "", false
		}
		return value, true
	}
	return "", false
}

func detectEarlyAnnotate(raw string) (turnCompletion, bool) {
	goal, ok := topLevelString(raw, topLevelGoalRe)
	if !ok || strings.TrimSpace(goal) == "" {
		return turnCompletion{}, false
	}
	text, _ := topLevelString(raw, topLevelTextRe)
	return turnCompletion{TurnAction: models.TurnAction{Type: "annotate", Text: text, Goal: goal}}, true
}

func shouldSpeakTurnText(turnType models.TurnType, ackSpoken bool) bool {
	switch turnType {
	case "annotate", "background_task":
		return false
	case "doing":
		return !ackSpoken
	default:
		return true
	}
}

func isHandOff(turnType models.TurnType) bool {
	switch turnType {
	case "doing", "annotate", "discover", "research", "panel", "remember", "web":
		return true
	}
	return false
}

func firstTopLevelKey(content string) string {
	m := firstTopLevelRe.FindStringSubmatch(content)
	if m == nil {
		return ""
	}
	return m[1]
}

var (
	panelRefPattern  = regexp.MustCompile(`^P\d+(\.\d+)?$`)
	wholePanelRef    = regexp.MustCompile(`^P\d+$`)
	memoryRefPattern = regexp.MustCompile(`^M\d+$`)
)

func allMatch(refs []string, pattern *regexp.Regexp) bool {
	for _, ref := range refs {
		if !pattern.MatchString(ref) {
			return false
		}
	}
	return len(refs) > 0
}

func oneRef(refs []string, pattern *regexp.Regexp) bool {
	return len(refs) == 1 && pattern.MatchString(refs[0])
}

var refChecks = map[models.TurnType]func(refs []string) string{
	"research": func(refs []string) string {
		if len(refs) == 0 || len(refs) > maxResearchRefs {
			return fmt.Sprintf("research needs 1 to %d refs, got %d", maxResearchRefs, len(refs))
		}
		return ""
	},
	"show_panel": func(refs []string) string {
		if !oneRef(refs, panelRefPattern) {
			return fmt.Sprintf("show_panel needs one panel ref such as P2 or P2.3, got %q", refs)
		}
		return ""
	},
	"panel": func(refs []string) string {
		if len(refs) > 0 && !oneRef(refs, wholePanelRef) {
			return fmt.Sprintf("panel takes at most one whole panel ref such as P2, got %q", refs)
		}
		return ""
	},
	"forget": func(refs []string) string {
		if !allMatch(refs, memoryRefPattern) {
			return fmt.Sprintf("forget needs memory refs such as M3, got %q", refs)
		}
		return ""
	},
}

func refProblem(parsed turnCompletion) string {
	check, allowed := refChecks[parsed.Type]
	if !allowed && len(parsed.Refs) > 0 {
		return fmt.Sprintf("refs set on %s", parsed.Type)
	}
	if allowed {
		return check(parsed.Refs)
	}
	return ""
}

type completionCheck func(parsed turnCompletion) string

var knownTurnTypes = map[models.TurnType]bool{
	"reply": true, "doing": true, "annotate": true, "discover": true, "background_task": true, "open": true,
	"research": true, "panel": true, "show_panel": true, "remember": true, "forget": true,
	"web": true,
}

func blank(text string) bool {
	return strings.TrimSpace(text) == ""
}

func when(broken func(turnCompletion) bool, problem func(turnCompletion) string) completionCheck {
	return func(parsed turnCompletion) string {
		if broken(parsed) {
			return problem(parsed)
		}
		return ""
	}
}

func fixed(text string) func(turnCompletion) string {
	return func(turnCompletion) string { return text }
}

func onlyOn(owner models.TurnType, field string, set func(turnCompletion) bool) completionCheck {
	return when(
		func(p turnCompletion) bool { return set(p) && p.Type != owner },
		func(p turnCompletion) string { return fmt.Sprintf("%s set on %s", field, p.Type) },
	)
}

func firstKeyIs(firstKey string) completionCheck {
	return when(
		func(turnCompletion) bool { return firstKey != "" && firstKey != "type" },
		fixed(fmt.Sprintf("first key was %q, not \"type\"", firstKey)),
	)
}

var knownType = when(
	func(p turnCompletion) bool { return !knownTurnTypes[p.Type] },
	func(p turnCompletion) string { return fmt.Sprintf("unknown type %q", p.Type) },
)

var completionChecks = []completionCheck{
	when(func(p turnCompletion) bool { return blank(p.Summary) }, fixed("missing summary")),
	when(
		func(p turnCompletion) bool { return isHandOff(p.Type) && blank(p.Goal) },
		func(p turnCompletion) string { return fmt.Sprintf("%s without goal", p.Type) },
	),
	when(
		func(p turnCompletion) bool { return !isHandOff(p.Type) && p.Goal != "" },
		func(p turnCompletion) string { return fmt.Sprintf("goal set on %s", p.Type) },
	),
	onlyOn("discover", "synonyms", func(p turnCompletion) bool { return len(p.Synonyms) > 0 }),
	onlyOn("doing", "finalAction or mode", func(p turnCompletion) bool { return p.FinalAction != "" || p.Mode != "" }),
	when(func(p turnCompletion) bool { return p.FinalAction != "" && p.Mode == "demo" }, fixed("finalAction set in demo mode")),
	onlyOn("doing", "values", func(p turnCompletion) bool { return len(p.Values) > 0 }),
	when(
		func(p turnCompletion) bool { return p.AnswerAfter != "" && p.Type != "doing" && p.Type != "discover" },
		func(p turnCompletion) string { return fmt.Sprintf("answerAfter set on %s", p.Type) },
	),
	when(
		func(p turnCompletion) bool { return len(p.Synonyms) > maxDiscoverSynonyms },
		func(p turnCompletion) string {
			return fmt.Sprintf("%d synonyms, max %d", len(p.Synonyms), maxDiscoverSynonyms)
		},
	),
	when(func(p turnCompletion) bool { return p.Type == "reply" && blank(p.Text) }, fixed("reply without text")),
	when(func(p turnCompletion) bool { return p.Type == "discover" && blank(p.Text) }, fixed("discover without text")),
	when(func(p turnCompletion) bool { return p.Type == "annotate" && !blank(p.Text) }, fixed("text set on annotate")),
	when(func(p turnCompletion) bool { return p.Type == "open" && !isWebAddress(p.URL) }, fixed("open without a web address")),
	refProblem,
	onlyOn("open", "url", func(p turnCompletion) bool { return p.URL != "" }),
	when(func(p turnCompletion) bool { return p.Type == "background_task" && p.Task == "" }, fixed("background_task without task")),
}

func withSafeFinalAction(parsed turnCompletion) turnCompletion {
	if parsed.Type != models.TurnTypeDoing || parsed.Mode == models.TurnModeDemo {
		parsed.FinalAction = ""
	}
	return parsed
}

func validateTurnCompletion(parsed turnCompletion, firstKey string) []string {
	var problems []string
	for _, check := range append([]completionCheck{knownType, firstKeyIs(firstKey)}, completionChecks...) {
		if problem := check(parsed); problem != "" {
			problems = append(problems, problem)
		}
	}
	return problems
}

const (
	maxFallbackSummaryRunes = 1500
	fallbackUserRunes       = 200
	fallbackReplyRunes      = 300
)

func fallbackSummary(previous, userWords, reply string) string {
	turn := fmt.Sprintf("Then the user said %q and Bui answered %q.", utils.Truncate(userWords, fallbackUserRunes), utils.Truncate(reply, fallbackReplyRunes))
	combined := []rune(strings.TrimSpace(previous + " " + turn))
	if len(combined) > maxFallbackSummaryRunes {
		combined = combined[len(combined)-maxFallbackSummaryRunes:]
	}
	return string(combined)
}

func isWebAddress(raw string) bool {
	address, err := url.Parse(strings.TrimSpace(raw))
	return err == nil && (address.Scheme == "https" || address.Scheme == "http") && address.Host != ""
}
