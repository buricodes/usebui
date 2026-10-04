package prompt

import "server-bui/internal/models"

func ComposeActionPrompt(message string, ctx models.BrowserContext, historySummary string, recentTurns []models.ConversationTurn, last *models.LastInteraction, gestureCandidates []models.GestureCandidate, activity models.SpokenActivity, pendingReply *models.PendingReply, pendingJob *models.PendingJob, followUp *models.TaskFollowUp, agentsBusy bool) (string, int) {
	var historySection, previousSection, pendingSection, jobSection, busySection, gestureSection, changesSection string
	if agentsBusy {
		busySection = AllAgentsBusyNotice + "\n\n"
	}
	if historySummary != "" || len(recentTurns) > 0 {
		historySection = FormatConversationMemory(historySummary, recentTurns) + "\n\n"
	}
	if last != nil {
		previousSection = FormatLastInteractionForTurn(*last) + "\n\n"
	}
	if pendingReply != nil {
		pendingSection = FormatPendingReply(*pendingReply) + "\n\n"
	}
	if pendingJob != nil {
		jobSection = FormatPendingJob(*pendingJob) + "\n\n"
	}
	if len(gestureCandidates) > 0 {
		gestureSection = FormatGestureCandidates(gestureCandidates) + "\n\n"
	}
	if !activity.Empty() {
		changesSection = FormatSpokenActivity(activity) + "\n\n"
	}
	trailer := "User message: " + message
	switch {
	case message == "" && followUp != nil:
		trailer = FormatTaskFollowUp(*followUp)
	case message == "":
		trailer = "No user message this turn — a proactive check-in, not something the user said. " +
			"Whatever's above (a background task update, a navigation reconciliation) is why it fired, react to that."
	}

	contextBlock := FormatBrowserContextForTurn(ctx)
	rest := historySection + previousSection + pendingSection + jobSection + busySection + gestureSection + changesSection + trailer
	return contextBlock + "\n\n" + rest, len(contextBlock)
}
