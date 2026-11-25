package models

const (
	maxPrimaryContentChars = 30000
	maxSelectionChars      = 5000
	maxTitleChars          = 300
	maxURLChars            = 2000
	maxNodeTextChars       = 500
	maxContextNodes        = 3000
	maxTranscriptChars     = 8000
)

func clip(text string, limit int) string {
	if len(text) <= limit {
		return text
	}
	return text[:limit]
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

func ClipQuestion(question string) string {
	return clip(question, maxTranscriptChars)
}
