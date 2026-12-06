package prompt

import (
	"fmt"
	"strings"
	"time"
)

const AgentPromptVersion = "v6"

var AgentSystemInstruction = text("agent.md")

func ComposeAgentBrief(task, page string, now time.Time) string {
	lines := []string{"The brief from Bui: " + task}
	if page != "" {
		lines = append(lines, "The page the user was on when they asked: "+page)
	}
	lines = append(lines, fmt.Sprintf("Today is %s.", now.Format("Monday 2 January 2006, 15:04 MST")))
	return strings.Join(lines, "\n")
}

func AgentSteerNote(text string) string {
	return "The user says: " + text
}

const (
	AgentNoAnswer       = "The user did not answer. Make the most reasonable assumption, say which one you made, and continue."
	AgentWrapUpSteps    = "You have used most of your steps. Wrap up now: finish what matters most and give your final message in the required format."
	AgentWrapUpTime     = "About 80% of your time is used. Wrap up now: finish what matters most and give your final message in the required format."
	AgentPlanUpdated    = "Plan updated."
	AgentResumedNote    = "Bui restarted while you were working. Carry on from where you were."
	AgentStoppedResult  = "Stopped by the user before this finished."
	AgentBrowserOffline = "Bui's browser isn't connected right now, so websites can't be opened. Do what you can without the browser, and say in your final message what still needs it."
	AgentBrowserTimeout = "This browser action took too long, so its outcome is unknown. Take a snapshot of the tab first to see whether it went through; never repeat it blindly."
	AgentCallCutOff     = "Bui restarted before this finished, so its outcome is unknown. Take a snapshot before carrying on; never repeat a send or submit blindly."
)
