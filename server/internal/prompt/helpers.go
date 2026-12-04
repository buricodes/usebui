package prompt

import (
	"fmt"
	"sort"
	"strings"
	"time"

	"server-bui/internal/models"
)

type HelperBrief struct {
	ID       string
	Label    string
	Status   models.AgentStatus
	Now      string
	Question string
	Result   string
	// Report is the full result after its first line, kept so Bui can read it out when asked.
	Report  string
	Failure string
	Since   time.Duration
}

type ActExtras struct {
	Memories []models.Memory
	Helpers  []HelperBrief
}

const (
	helperResultRunes = 240
	// Only the newest finished reports go in whole: enough for "read me what it found" without
	// paying for every old report on every round.
	helperReportsInFull = 2
	helperReportRunes   = 3000
)

func formatHelpers(helpers []HelperBrief) string {
	lines := []string{"Your helpers, oldest first (tell one something with its id):"}
	inFull := newestReports(helpers)
	for i, helper := range helpers {
		lines = append(lines, fmt.Sprintf("- [%s] %s: %s", helper.ID, helper.Label, helperState(helper)))
		if inFull[i] {
			lines = append(lines, "  Its full report:", indent(clipRunes(helper.Report, helperReportRunes)))
		}
	}
	return strings.Join(lines, "\n")
}

// newestReports picks the reports that finished last, which is not the order helpers started in.
func newestReports(helpers []HelperBrief) map[int]bool {
	var done []int
	for i, helper := range helpers {
		if helper.Status == models.AgentStatusDone && strings.TrimSpace(helper.Report) != "" {
			done = append(done, i)
		}
	}
	sort.SliceStable(done, func(a, b int) bool { return helpers[done[a]].Since < helpers[done[b]].Since })
	chosen := map[int]bool{}
	for _, i := range done[:min(len(done), helperReportsInFull)] {
		chosen[i] = true
	}
	return chosen
}

func indent(text string) string {
	lines := strings.Split(strings.TrimSpace(text), "\n")
	for i, line := range lines {
		lines[i] = "    " + line
	}
	return strings.Join(lines, "\n")
}

func helperState(helper HelperBrief) string {
	switch helper.Status {
	case models.AgentStatusWaiting:
		return fmt.Sprintf("waiting for the user to answer %q", helper.Question)
	case models.AgentStatusDone:
		return fmt.Sprintf("finished %s ago: %s", roughly(helper.Since), clipRunes(helper.Result, helperResultRunes))
	case models.AgentStatusFailed:
		return "stopped: " + helper.Failure
	case models.AgentStatusCancelled:
		return "stopped by the user"
	}
	if helper.Now != "" {
		return "working, now: " + helper.Now
	}
	return "working"
}

func roughly(since time.Duration) string {
	if since < time.Minute {
		return "moments"
	}
	return fmt.Sprintf("%d min", int(since.Minutes()))
}
