package models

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

func (a SpokenActivity) PassedThrough() int {
	count := 0
	for _, page := range a.Journey {
		if page.PassedThrough {
			count++
		}
	}
	return count
}
