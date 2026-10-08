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
	case "doing", "annotate", "discover", "research":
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

func validateTurnCompletion(parsed turnCompletion, firstKey string) []string {
	var problems []string
	add := func(format string, args ...any) {
		problems = append(problems, fmt.Sprintf(format, args...))
	}

	switch parsed.Type {
	case "reply", "doing", "annotate", "discover", "background_task", "open", "research":
	default:
		add("unknown type %q", parsed.Type)
	}
	if firstKey != "" && firstKey != "type" {
		add("first key was %q, not \"type\"", firstKey)
	}
	if strings.TrimSpace(parsed.Summary) == "" {
		add("missing summary")
	}
	if isHandOff(parsed.Type) && strings.TrimSpace(parsed.Goal) == "" {
		add("%s without goal", parsed.Type)
	}
	if !isHandOff(parsed.Type) && parsed.Goal != "" {
		add("goal set on %s", parsed.Type)
	}
	if len(parsed.Synonyms) > 0 && parsed.Type != "discover" {
		add("synonyms set on %s", parsed.Type)
	}
	if (parsed.FinalAction != "" || parsed.Mode != "") && parsed.Type != "doing" {
		add("finalAction or mode set on %s", parsed.Type)
	}
	if parsed.FinalAction != "" && parsed.Mode == "demo" {
		add("finalAction set in demo mode")
	}
	if len(parsed.Values) > 0 && parsed.Type != "doing" {
		add("values set on %s", parsed.Type)
	}
	if parsed.AnswerAfter != "" && parsed.Type != "doing" {
		add("answerAfter set on %s", parsed.Type)
	}
	if len(parsed.Synonyms) > maxDiscoverSynonyms {
		add("%d synonyms, max %d", len(parsed.Synonyms), maxDiscoverSynonyms)
	}
	if parsed.Type == "reply" && strings.TrimSpace(parsed.Text) == "" {
		add("reply without text")
	}
	if parsed.Type == "discover" && strings.TrimSpace(parsed.Text) == "" {
		add("discover without text")
	}
	if parsed.Type == "annotate" && strings.TrimSpace(parsed.Text) != "" {
		add("text set on annotate")
	}
	if parsed.Type == "open" && !isWebAddress(parsed.URL) {
		add("open without a web address")
	}
	if parsed.Type == "research" && (len(parsed.Refs) == 0 || len(parsed.Refs) > maxResearchRefs) {
		add("research needs 1 to %d refs, got %d", maxResearchRefs, len(parsed.Refs))
	}
	if len(parsed.Refs) > 0 && parsed.Type != "research" {
		add("refs set on %s", parsed.Type)
	}
	if parsed.URL != "" && parsed.Type != "open" {
		add("url set on %s", parsed.Type)
	}
	if parsed.Type == "background_task" && parsed.Task == "" {
		add("background_task without task")
	}
	if len(parsed.Blocks) > 0 && parsed.Type != "reply" {
		add("blocks set on %s", parsed.Type)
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
