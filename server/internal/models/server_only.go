package models

import "strings"

type PendingJob struct {
	AgentName string
	Status    string
	Result    string
	Error     string
}

type SpokenActivity struct {
	Journey     []JourneyPage
	PageChanges []PageChange
}

func (a SpokenActivity) Empty() bool {
	return len(a.Journey) == 0 && len(a.PageChanges) == 0
}

func (a SpokenActivity) JourneyTitles() string {
	titles := make([]string, len(a.Journey))
	for i, page := range a.Journey {
		titles[i] = page.Title
	}
	return strings.Join(titles, " | ")
}

func (a SpokenActivity) PassedThrough() int {
	count := 0
	for _, page := range a.Journey {
		if page.PassedThrough {
			count++
		}
	}
	return count
}
