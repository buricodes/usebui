package prompt

import (
	"fmt"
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
	Failure  string
	Since    time.Duration
}

type ActExtras struct {
	Memories []models.Memory
	Helpers  []HelperBrief
}

const helperResultRunes = 240

func formatHelpers(helpers []HelperBrief) string {
	lines := []string{"Your helpers, oldest first (tell one something with its id):"}
	for _, helper := range helpers {
		lines = append(lines, fmt.Sprintf("- [%s] %s: %s", helper.ID, helper.Label, helperState(helper)))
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
