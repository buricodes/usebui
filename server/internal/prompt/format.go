package prompt

import (
	"encoding/json"
	"fmt"
	"strings"

	"server-bui/internal/models"
)

func listOrNone(items []string) string {
	if len(items) == 0 {
		return "none"
	}
	return strings.Join(items, ", ")
}

func orNone(s string) string {
	if s == "" {
		return "none"
	}
	return fmt.Sprintf(`"%s"`, s)
}

func describeLabeledElement(el models.LabeledElement) string {
	if el.Selected {
		return el.Label + " (currently selected)"
	}
	if el.Current {
		return el.Label + " (current page)"
	}
	return el.Label
}

func listLabeledOrNone(items []models.LabeledElement) string {
	labels := make([]string, len(items))
	for i, el := range items {
		labels[i] = describeLabeledElement(el)
	}
	return listOrNone(labels)
}

func FormatBrowserContext(ctx models.BrowserContext) string {
	inputSummaries := make([]string, len(ctx.Page.Inputs))
	for i, input := range ctx.Page.Inputs {
		inputSummaries[i] = fmt.Sprintf("%s (%s)", input.Label, input.Type)
	}

	lines := []string{
		fmt.Sprintf(`Page: "%s" (%s)`, ctx.Title, ctx.URL),
		"Visible headings: " + listOrNone(ctx.Page.Headings),
		"Visible buttons: " + listLabeledOrNone(ctx.Page.Buttons),
		"Visible links: " + listLabeledOrNone(ctx.Page.Links),
		"Visible inputs: " + listOrNone(inputSummaries),
		"Open dialogs: " + listOrNone(ctx.Dialogs),
	}
	if ctx.Selection != "" {
		lines = append(lines, fmt.Sprintf(`Selected text: "%s"`, ctx.Selection))
	}
	if ctx.PrimaryContent != "" {
		lines = append(lines, fmt.Sprintf(`Primary content: "%s"`, ctx.PrimaryContent))
	}
	if ctx.FocusedElement != nil {
		label := ctx.FocusedElement.Label
		if label == "" {
			label = ctx.FocusedElement.Type
		}
		line := "Currently focused: " + label
		if ctx.FocusedElement.Value != "" {
			line += fmt.Sprintf(` (current value: "%s")`, ctx.FocusedElement.Value)
		}
		lines = append(lines, line)
	}

	if ctx.ActiveDialog != nil {
		dialogInputSummaries := make([]string, len(ctx.ActiveDialog.Inputs))
		for i, input := range ctx.ActiveDialog.Inputs {
			dialogInputSummaries[i] = fmt.Sprintf("%s (%s)", input.Label, input.Type)
		}
		lines = append(lines, fmt.Sprintf(
			`A dialog titled "%s" is currently open. Its buttons: %s. Its inputs: %s. `+
				`The background page's buttons/inputs listed above are not directly interactable while this `+
				`dialog is open — prefer a target from inside the dialog instead.`,
			ctx.ActiveDialog.Label, listLabeledOrNone(ctx.ActiveDialog.Buttons), listOrNone(dialogInputSummaries),
		))
	}

	return strings.Join(lines, "\n")
}

type observation struct {
	succeeded  bool
	confidence string
}

func hasEventType(events []models.ObservationEvent, t string) bool {
	for _, e := range events {
		if e.Type == t {
			return true
		}
	}
	return false
}

func observeOutcome(action models.BuiActionInput, verification models.ContextVerification, events []models.ObservationEvent) observation {
	if hasEventType(events, "TargetNotFound") {
		return observation{succeeded: false, confidence: "strong"}
	}
	if action.Type == "fill" {
		return observation{succeeded: hasEventType(events, "FieldValueConfirmed"), confidence: "strong"}
	}
	if action.Type == "autofill" {
		for _, e := range events {
			if e.Type == "FieldsAutofilled" {
				return observation{succeeded: e.Count > 0, confidence: "strong"}
			}
		}
		return observation{succeeded: false, confidence: "strong"}
	}
	if hasEventType(events, "ModalOpened") {
		return observation{succeeded: true, confidence: "strong"}
	}

	succeeded := verification.URLChanged || verification.TitleChanged || verification.FocusedElementChanged ||
		verification.DialogsChanged || verification.ContextChanged
	return observation{succeeded: succeeded, confidence: "weak"}
}

func formatObservationEvent(event models.ObservationEvent) string {
	switch event.Type {
	case "ModalOpened":
		return fmt.Sprintf(`a dialog opened ("%s")`, event.Label)
	case "ModalClosed":
		return fmt.Sprintf(`a dialog closed ("%s")`, event.Label)
	case "TargetNotFound":
		return "the target didn't match anything on the page at all"
	case "FieldValueConfirmed":
		return "the field value was confirmed set"
	case "FieldValueNotConfirmed":
		return "the field value was NOT actually set"
	case "FieldsAutofilled":
		return fmt.Sprintf("%d field(s) were autofilled", event.Count)
	default:
		return ""
	}
}

func describeOutcome(action models.BuiActionInput, verification models.ContextVerification, events []models.ObservationEvent) string {
	obs := observeOutcome(action, verification, events)

	var eventSummary string
	hasEvents := len(events) > 0
	if hasEvents {
		parts := make([]string, len(events))
		for i, e := range events {
			parts[i] = formatObservationEvent(e)
		}
		eventSummary = strings.Join(parts, "; ")
	}

	if hasEventType(events, "TargetNotFound") {
		return fmt.Sprintf(
			"Observation: %s. Don't reuse that exact wording — look carefully at the "+
				"current snapshot for text that appears there verbatim, or reconsider whether this is "+
				"really the right next step.",
			eventSummary,
		)
	}

	if action.Type == "fill" && !obs.succeeded {
		return fmt.Sprintf(
			"Observation: %s. Do not assume the fill worked, and do not propose the exact "+
				"same fill again. Try a different, more specific target, or check whether the field is "+
				"actually fillable.",
			eventSummary,
		)
	}

	if hasEvents {
		if obs.succeeded {
			return fmt.Sprintf(
				"Observation: %s. That action appeared to succeed — use the new dialog/page "+
					"state above to decide the next step, do not just repeat the previous action.",
				eventSummary,
			)
		}
		return fmt.Sprintf(
			"Observation: %s. That action did not appear to meaningfully change the page "+
				"— it likely targeted the wrong element. Do NOT propose that exact same action again.",
			eventSummary,
		)
	}

	if obs.succeeded {
		verificationJSON, _ := json.Marshal(verification)
		return fmt.Sprintf("That action appeared to succeed (%s).", string(verificationJSON))
	}
	return "That action did not appear to change the page at all — it likely targeted the wrong element. " +
		"Do NOT propose that exact same action again; choose a different, more specific target instead."
}

func FormatLastInteraction(last models.LastInteraction) string {
	actionJSON, _ := json.Marshal(last.Action)
	return strings.Join([]string{
		fmt.Sprintf(`Previous request: "%s"`, last.UserRequest),
		fmt.Sprintf("Previous action taken: %s", string(actionJSON)),
		describeOutcome(last.Action, last.Verification, last.Events),
	}, "\n")
}

func FormatConversationMemory(summary string, recentTurns []models.ConversationTurn) string {
	var lines []string
	if summary != "" {
		lines = append(lines, fmt.Sprintf(`Summary of the conversation so far: %s`, summary))
	}
	if len(recentTurns) > 0 {
		lines = append(lines, "Most recent exchange(s), verbatim:")
		for _, turn := range recentTurns {
			lines = append(lines, fmt.Sprintf(`User: "%s"`, turn.User))
			lines = append(lines, fmt.Sprintf(`Bui: "%s"`, turn.Bui))
		}
	}
	return strings.Join(lines, "\n")
}

func FormatTeachContext(tc models.TeachContext) string {
	lines := []string{"A teach walkthrough is currently paused. Its original steps:"}
	for i, step := range tc.Steps {
		marker := ""
		if i == tc.CurrentIndex {
			marker = " <- showing when interrupted"
		}
		lines = append(lines, fmt.Sprintf(`%d. type: "%s", target: "%s", explanation: "%s"%s`, i+1, step.Type, step.Target, step.Explanation, marker))
	}
	return strings.Join(lines, "\n")
}

func FormatGestureCandidates(candidates []models.GestureCandidate) string {
	lines := []string{"The user pointed at or circled something on the page while asking their question. Ranked candidates for what they're referring to, best match first:"}
	for i, cand := range candidates {
		role := cand.Role
		if role == "" {
			role = "none"
		}
		lines = append(lines, fmt.Sprintf(
			`%d. tag: %s, role: %s, text: %s, value: %s, url: %s, style: {color: "%s", background: "%s", fontSize: "%s"} (score %.2f)`,
			i+1, cand.Tag, role, orNone(cand.Text), orNone(cand.Value), orNone(cand.URL),
			cand.Style.Color, cand.Style.BackgroundColor, cand.Style.FontSize, cand.Score,
		))
	}
	return strings.Join(lines, "\n")
}

func FormatPendingReply(pr models.PendingReply) string {
	lines := []string{
		"Left unsaid before the navigation: " + orNone(pr.UnspokenText),
		"Expected landing page: " + orNone(pr.ExpectedPage),
	}
	if pr.LandingMatched {
		lines = append(lines, "The user landed where expected.")
	} else {
		lines = append(lines, "The user landed somewhere other than expected.")
	}
	return strings.Join(lines, "\n")
}

const AllAgentsBusyNotice = "All background agents are currently busy. Do not choose \"background_task\" this turn no matter what's asked — if the request would need one, respond with \"reply\" and say honestly, in character, that everyone's occupied right now."

func FormatPendingJob(pj models.PendingJob) string {
	switch pj.Status {
	case "succeeded":
		return fmt.Sprintf("Background task update: %s just finished. Result:\n%s", pj.AgentName, pj.Result)
	case "failed":
		return fmt.Sprintf("Background task update: %s ran into a problem and didn't finish. What went wrong: %s", pj.AgentName, describeJobFailure(pj.Error))
	default:
		return fmt.Sprintf("Background task update: %s is still working on it, not done yet.", pj.AgentName)
	}
}

// Raw Go error text never reaches voice output, only this description does.
func describeJobFailure(rawError string) string {
	switch rawError {
	case "not_logged_in":
		return "couldn't get in, looks like you're not logged into that site"
	default:
		return "an internal problem on my end, nothing you did wrong"
	}
}

func FormatPlan(plan []string) string {
	quoted := make([]string, len(plan))
	for i, step := range plan {
		quoted[i] = fmt.Sprintf(`"%s"`, step)
	}
	return "Remaining steps after this one: " + strings.Join(quoted, ", ") + "."
}
