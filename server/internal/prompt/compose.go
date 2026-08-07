package prompt

import "server-bui/internal/models"

func ComposeActionPrompt(message string, ctx models.BrowserContext, last *models.LastInteraction, plan []string) string {
	var previousSection, planSection string
	if last != nil {
		previousSection = FormatLastInteraction(*last) + "\n\n"
	}
	if len(plan) > 0 {
		planSection = FormatPlan(plan) + "\n\n"
	}
	return previousSection + planSection + FormatBrowserContext(ctx) + "\n\nUser message: " + message
}
