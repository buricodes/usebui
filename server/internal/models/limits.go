package models

const (
	maxPrimaryContentChars = 30000
	maxSelectionChars      = 5000
	maxTitleChars          = 300
	maxURLChars            = 2000
	maxNodeTextChars       = 500
	maxContextNodes        = 3000
	maxTranscriptChars     = 8000
	maxHistoryChars        = 4000
	maxRecentTurns         = 8
	maxTurnTextChars       = 3000
	maxPageChanges         = 40
	maxGestureCandidates   = 20
	maxKeptPanels          = 12
	maxResearchedPages     = 4
	maxResearchedChars     = 15000
)

func clip(text string, limit int) string {
	if len(text) <= limit {
		return text
	}
	return text[:limit]
}

func lastN[T any](items []T, limit int) []T {
	if len(items) <= limit {
		return items
	}
	return items[len(items)-limit:]
}

func CapContext(context *BrowserContext) {
	context.URL = clip(context.URL, maxURLChars)
	context.Title = clip(context.Title, maxTitleChars)
	context.Selection = clip(context.Selection, maxSelectionChars)
	context.PrimaryContent = clip(context.PrimaryContent, maxPrimaryContentChars)
	budget := maxContextNodes
	capNode(&context.Tree, &budget)
}

func capNode(node *ContextNode, budget *int) {
	*budget--
	node.Name = clip(node.Name, maxNodeTextChars)
	node.Value = clip(node.Value, maxNodeTextChars)
	node.Placeholder = clip(node.Placeholder, maxNodeTextChars)
	kept := node.Children[:0]
	for i := range node.Children {
		if *budget <= 0 {
			break
		}
		capNode(&node.Children[i], budget)
		kept = append(kept, node.Children[i])
	}
	node.Children = kept
}

func CapTurnPayload(payload *TurnPayload) {
	CapContext(&payload.Context)
	payload.Transcript = clip(payload.Transcript, maxTranscriptChars)
	payload.HistorySummary = clip(payload.HistorySummary, maxHistoryChars)
	payload.RecentTurns = lastN(payload.RecentTurns, maxRecentTurns)
	for i := range payload.RecentTurns {
		payload.RecentTurns[i].User = clip(payload.RecentTurns[i].User, maxTurnTextChars)
		payload.RecentTurns[i].Bui = clip(payload.RecentTurns[i].Bui, maxTurnTextChars)
	}
	payload.PageChanges = lastN(payload.PageChanges, maxPageChanges)
	payload.GestureCandidates = lastN(payload.GestureCandidates, maxGestureCandidates)
	payload.Panels = lastN(payload.Panels, maxKeptPanels)
	if payload.FollowUp != nil {
		payload.FollowUp.Question = clip(payload.FollowUp.Question, maxTranscriptChars)
		payload.FollowUp.Pages = lastN(payload.FollowUp.Pages, maxResearchedPages)
		for i := range payload.FollowUp.Pages {
			payload.FollowUp.Pages[i].Text = clip(payload.FollowUp.Pages[i].Text, maxResearchedChars)
		}
	}
	if payload.PendingReply != nil {
		payload.PendingReply.UnspokenText = clip(payload.PendingReply.UnspokenText, maxTurnTextChars)
	}
}

func ClipQuestion(question string) string {
	return clip(question, maxTranscriptChars)
}
