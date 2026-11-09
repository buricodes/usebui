package turn

import (
	"net/url"

	"server-bui/global"
	"server-bui/internal/models"
	"server-bui/internal/prompt"
)

func (r *run) speakEndingLine() bool {
	followUp := r.req.FollowUp
	if followUp == nil || followUp.Kind != models.FollowUpKindEnding || !r.ack.Available() {
		return false
	}
	message := prompt.ComposeEndingLineMessage(lastUserWords(r.req.RecentTurns), followUp.Question, r.req.BrowserContext.Title)
	line, err := r.ack.EndingLine(r.ctx, message)
	if err != nil || line == "" {
		global.Logger.Warn("ending line fell back to the full turn", "error", errText(err))
		return false
	}
	r.say(line)
	global.Logger.Info("turn done (ending line)", "elapsedMs", r.elapsedMs())
	r.done("")
	return true
}

func (r *run) lookUpWeb() {
	followUp := r.req.FollowUp
	if followUp == nil || followUp.Kind != models.FollowUpKindLookup || r.ack == nil || !r.ack.Available() {
		return
	}
	page := r.req.BrowserContext
	findings, err := r.ack.WebAnswer(r.ctx, followUp.Question, page.Title, siteOf(page.URL))
	if err != nil {
		global.Logger.Warn("web answer failed, answering without it", "error", err)
		return
	}
	r.web = findings
}

func siteOf(address string) string {
	parsed, err := url.Parse(address)
	if err != nil {
		return ""
	}
	return parsed.Hostname() + parsed.EscapedPath()
}

func errText(err error) string {
	if err == nil {
		return "empty line"
	}
	return err.Error()
}

func lastUserWords(turns []models.ConversationTurn) string {
	if len(turns) == 0 {
		return ""
	}
	return turns[len(turns)-1].User
}
