package prompt

import (
	"fmt"
	"strings"
	"time"

	"server-bui/internal/models"
)

const AgentPromptVersion = "v10"

var AgentSystemInstruction = text("agent.md")

const ResearcherPromptVersion = "v2"

var ResearcherSystemInstruction = text("researcher.md")

func ComposeResearchBrief(question, focus, report string, now time.Time) string {
	lines := []string{"The report: " + report, "Your question: " + question}
	if focus != "" {
		lines = append(lines, "What to find: "+focus)
	}
	lines = append(lines, fmt.Sprintf("Today is %s.", now.Format("Monday 2 January 2006")))
	return strings.Join(lines, "\n")
}

var depthNotes = map[models.AgentDepth]string{
	models.AgentDepthQuick:   "Depth: quick. They want one answer fast. One to three searches, read a page only to confirm the answer, and keep the report short.",
	models.AgentDepthCompare: "Depth: compare. Read the pages of the options you weigh (shops, specs, reviews) before you judge, then give a ranked shortlist with the reasons and prices.",
	models.AgentDepthDeep:    "Depth: deep. This is a full research report, the kind that takes a person hours. Start with an outline of the questions it must answer and make those your plan. Search widely, then read the best sources in full rather than trusting snippets, preferring primary ones (official pages, papers, data). Check each key fact in two independent sources and say where sources disagree. Use research to send the outline's questions out to researchers at once (up to five, one clear question each), read what they bring back, then fill any gap with your own searches. Write a structured report: the answer up top, then a section per question with numbers and dates, a source link after each claim, and what is still uncertain at the end.",
}

func ComposeAgentBrief(task, page string, depth models.AgentDepth, now time.Time) string {
	lines := []string{"The brief from Bui: " + task}
	if note, ok := depthNotes[depth]; ok {
		lines = append(lines, note)
	}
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
