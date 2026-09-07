package prompt

import "server-bui/internal/models"

func ComposeActionPrompt(message string, ctx models.BrowserContext, historySummary string, recentTurns []models.ConversationTurn, teachContext *models.TeachContext, last *models.LastInteraction, plan []string, gestureCandidates []models.GestureCandidate, pendingReply *models.PendingReply, pendingJob *models.PendingJob, agentsBusy bool) (string, int) {
	var historySection, teachSection, previousSection, pendingSection, jobSection, busySection, planSection, gestureSection string
	if agentsBusy {
		busySection = AllAgentsBusyNotice + "\n\n"
	}
	if historySummary != "" || len(recentTurns) > 0 {
		historySection = FormatConversationMemory(historySummary, recentTurns) + "\n\n"
	}
	if teachContext != nil {
		teachSection = FormatTeachContext(*teachContext) + "\n\n"
	}
	if last != nil {
		previousSection = FormatLastInteraction(*last) + "\n\n"
	}
	if pendingReply != nil {
		pendingSection = FormatPendingReply(*pendingReply) + "\n\n"
	}
	if pendingJob != nil {
		jobSection = FormatPendingJob(*pendingJob) + "\n\n"
	}
	if len(plan) > 0 {
		planSection = FormatPlan(plan) + "\n\n"
	}
	if len(gestureCandidates) > 0 {
		gestureSection = FormatGestureCandidates(gestureCandidates) + "\n\n"
	}
	trailer := "User message: " + message
	if message == "" {
		trailer = "No user message this turn — a proactive check-in, not something the user said. " +
			"Whatever's above (a background task update, a navigation reconciliation) is why it fired, react to that."
	}

	contextBlock := FormatBrowserContext(ctx)
	rest := historySection + teachSection + previousSection + pendingSection + jobSection + busySection + planSection + gestureSection + trailer
	return contextBlock + "\n\n" + rest, len(contextBlock)
}
