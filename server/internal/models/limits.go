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

func ShrinkContext(context BrowserContext) BrowserContext {
	context.PrimaryContent = clip(context.PrimaryContent, len(context.PrimaryContent)/2)
	budget := countNodes(context.Tree) / 2
	context.Tree = copyWithin(context.Tree, &budget)
	return context
}

func countNodes(node ContextNode) int {
	count := 1
	for _, child := range node.Children {
		count += countNodes(child)
	}
	return count
}

func copyWithin(node ContextNode, budget *int) ContextNode {
	*budget--
	children := node.Children
	node.Children = nil
	for _, child := range children {
		if *budget <= 0 {
			break
		}
		node.Children = append(node.Children, copyWithin(child, budget))
	}
	return node
}
