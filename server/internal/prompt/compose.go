package prompt

import "server-bui/internal/models"

type ActionPromptInput struct {
	Message           string
	Context           models.BrowserContext
	HistorySummary    string
	RecentTurns       []models.ConversationTurn
	Last              *models.LastInteraction
	GestureCandidates []models.GestureCandidate
	Activity          models.SpokenActivity
	PendingReply      *models.PendingReply
	PendingJob        *models.PendingJob
	FollowUp          *models.TaskFollowUp
	AgentsBusy        bool
	Panels            []models.KeptPanel
	Memories          []models.Memory
	Plan              models.PlanStatus
	Device            models.Device
	WebFindings       string
}

func ComposeActionPrompt(in ActionPromptInput) (string, int) {
	message, ctx, historySummary, recentTurns, last := in.Message, in.Context, in.HistorySummary, in.RecentTurns, in.Last
	gestureCandidates, activity, pendingReply, pendingJob, followUp, agentsBusy := in.GestureCandidates, in.Activity, in.PendingReply, in.PendingJob, in.FollowUp, in.AgentsBusy
	var historySection, previousSection, pendingSection, jobSection, busySection, gestureSection, changesSection, panelsSection string
	if len(in.Panels) > 0 {
		panelsSection = FormatKeptPanels(in.Panels) + "\n\n"
	}
	if len(in.Memories) > 0 {
		panelsSection += FormatMemories(in.Memories) + "\n\n"
	}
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
	case message == "" && followUp != nil && followUp.Kind == models.FollowUpKindLookup:
		trailer = FormatLookupFollowUp(*followUp, in.WebFindings)
	case message == "" && followUp != nil:
		trailer = FormatTaskFollowUp(*followUp)
	case message == "":
		trailer = "No user message this turn — a proactive check-in, not something the user said. " +
			"Whatever's above (a background task update, a navigation reconciliation) is why it fired, react to that."
	}

	contextBlock := FormatBrowserContextForTurn(ctx)
	rest := historySection + previousSection + pendingSection + jobSection + busySection + gestureSection + changesSection + panelsSection + FormatPlan(in.Plan) + FormatDevice(in.Device) + trailer
	return contextBlock + "\n\n" + rest, len(contextBlock)
}
