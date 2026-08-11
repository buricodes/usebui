package prompt

import "server-bui/internal/models"

func ComposeActionPrompt(message string, ctx models.BrowserContext, historySummary string, recentTurns []models.ConversationTurn, teachContext *models.TeachContext, last *models.LastInteraction, plan []string, gestureCandidates []models.GestureCandidate, pendingReply *models.PendingReply) string {
	var historySection, teachSection, previousSection, pendingSection, planSection, gestureSection string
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
	if len(plan) > 0 {
		planSection = FormatPlan(plan) + "\n\n"
	}
	if len(gestureCandidates) > 0 {
		gestureSection = FormatGestureCandidates(gestureCandidates) + "\n\n"
	}
	trailer := "User message: " + message
	if message == "" {
		trailer = "No user message this turn — proactive check-in triggered by page navigation, not something the user said."
	}
	return historySection + teachSection + previousSection + pendingSection + planSection + FormatBrowserContext(ctx) + "\n\n" + gestureSection + trailer
}
