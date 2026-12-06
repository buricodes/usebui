package agents

import (
	"context"

	"server-bui/internal/models"
	"server-bui/internal/service/anthropic"
	"server-bui/pkg/analytics"
)

var finishedStatuses = map[models.AgentStatus]bool{
	models.AgentStatusDone:      true,
	models.AgentStatusFailed:    true,
	models.AgentStatusCancelled: true,
}

func reportStarted(ctx context.Context, st *state, asked models.AgentDepth) {
	analytics.Capture(ctx, "helper_started", analytics.Props{
		"depth":        st.depth,
		"asked_depth":  asked,
		"short_report": st.short,
	})
}

func (r *runner) addCost(result anthropic.Result) {
	r.costUSD += anthropic.CostUSD(r.profile().model, result.Usage)
}

func (r *runner) reportFinished() {
	if !finishedStatuses[r.st.status] {
		return
	}
	// cost_usd and active_s cover this run only; sum them per job_id to get a steered job's total.
	analytics.CaptureFor(r.st.analyticsID, "helper_finished", analytics.Props{
		"job_id":       r.st.id,
		"follow_up":    r.st.followUp,
		"depth":        r.st.depth,
		"status":       r.st.status,
		"steps":        r.st.steps,
		"active_s":     int(r.active().Seconds()),
		"waited_s":     int(r.waited.Seconds()),
		"cost_usd":     r.costUSD,
		"model":        r.profile().model,
		"short_report": r.st.short,
		"failure":      r.st.failure,
	})
}
