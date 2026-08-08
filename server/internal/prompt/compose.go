package prompt

import "server-bui/internal/models"

func ComposeActionPrompt(message string, ctx models.BrowserContext, history []models.ConversationTurn, teachContext *models.TeachContext, last *models.LastInteraction, plan []string) string {
	var historySection, teachSection, previousSection, planSection string
	if len(history) > 0 {
		historySection = FormatHistory(history) + "\n\n"
	}
	if teachContext != nil {
		teachSection = FormatTeachContext(*teachContext) + "\n\n"
	}
	if last != nil {
		previousSection = FormatLastInteraction(*last) + "\n\n"
	}
	if len(plan) > 0 {
		planSection = FormatPlan(plan) + "\n\n"
	}
	return historySection + teachSection + previousSection + planSection + FormatBrowserContext(ctx) + "\n\nUser message: " + message
}
