package prompt

import (
	"fmt"

	"server-bui/internal/models"
)

type shrinkStep func(page *models.JourneyPage)

var shrinkSteps = []shrinkStep{
	func(page *models.JourneyPage) {
		if page.Content != nil {
			page.Content = headingsOnly(*page.Content)
		}
	},
	func(page *models.JourneyPage) {
		page.Content = nil
	},
	func(page *models.JourneyPage) {
		for i := range page.Changes {
			page.Changes[i].Content = nil
		}
	},
}

func headingsOnly(node models.ContextNode) *models.ContextNode {
	var kept []models.ContextNode
	total := 0
	var walk func(models.ContextNode)
	walk = func(parent models.ContextNode) {
		for _, child := range parent.Children {
			total++
			if child.Role == "heading" {
				kept = append(kept, models.ContextNode{Role: child.Role, Name: child.Name})
			}
			walk(child)
		}
	}
	walk(node)
	if hidden := total - len(kept); hidden > 0 {
		kept = append(kept, models.ContextNode{Role: staticTextRole, Name: fmt.Sprintf("(%d other items not shown, the journey was too long)", hidden)})
	}
	return &models.ContextNode{Role: node.Role, Children: kept}
}

func copyJourney(pages []models.JourneyPage) []models.JourneyPage {
	copied := make([]models.JourneyPage, len(pages))
	for i, page := range pages {
		page.Changes = append([]models.PageChange(nil), page.Changes...)
		copied[i] = page
	}
	return copied
}

func FitSpokenActivity(activity models.SpokenActivity, budget int) (models.SpokenActivity, int) {
	if budget <= 0 || len(FormatSpokenActivity(activity)) <= budget {
		return activity, 0
	}
	fitted := models.SpokenActivity{Journey: copyJourney(activity.Journey), PageChanges: activity.PageChanges}
	shrunk := map[int]bool{}
	for _, step := range shrinkSteps {
		for i := range fitted.Journey {
			step(&fitted.Journey[i])
			shrunk[i] = true
			if len(FormatSpokenActivity(fitted)) <= budget {
				return fitted, len(shrunk)
			}
		}
	}
	return fitted, len(shrunk)
}
