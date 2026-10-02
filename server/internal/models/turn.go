package models

import (
	"encoding/json"

	"server-bui/pkg/apperr"
)

type TranscriptEvent struct {
	Text string `json:"text"`
}

type ReplySentenceEvent struct {
	Index int    `json:"index"`
	Text  string `json:"text"`
}

type AudioChunkEvent struct {
	SentenceIndex int    `json:"sentenceIndex"`
	Seq           int    `json:"seq"`
	Mime          string `json:"mime"`
	B64           string `json:"b64"`
}

type AcknowledgmentEvent struct {
	Text string `json:"text"`
	Mime string `json:"mime"`
	B64  string `json:"b64"`
}

type ActionEvent struct {
	Type        string            `json:"type"`
	Target      string            `json:"target,omitempty"`
	Value       string            `json:"value,omitempty"`
	Query       string            `json:"query,omitempty"`
	Text        string            `json:"text,omitempty"`
	Goal        string            `json:"goal,omitempty"`
	Synonyms    []string          `json:"synonyms,omitempty"`
	Values      map[string]string `json:"values,omitempty"`
	FinalAction string            `json:"finalAction,omitempty"`
	Mode        string            `json:"mode,omitempty"`
	Plan        []string          `json:"plan,omitempty"`
	AgentName   string            `json:"agentName,omitempty"`
	JobID       int64             `json:"jobId,omitempty"`
	TaskType    string            `json:"taskType,omitempty"`
}

type ErrorEvent struct {
	Stage   string `json:"stage"`
	Message string `json:"message"`
	apperr.Info
}

type UIBlockInstruction struct {
	Kind          string          `json:"kind"`
	Component     string          `json:"component,omitempty"`
	Data          json.RawMessage `json:"data,omitempty"`
	Caption       string          `json:"caption,omitempty"`
	Text          string          `json:"text,omitempty"`
	AfterSentence int             `json:"afterSentence"`
}

type UIBlockEvent struct {
	ID        string          `json:"id"`
	Kind      string          `json:"kind"`
	Component string          `json:"component,omitempty"`
	Data      json.RawMessage `json:"data,omitempty"`
	Caption   string          `json:"caption,omitempty"`
	Text      string          `json:"text,omitempty"`
}

type UIRevealEvent struct {
	ID string `json:"id"`
}

type PendingJobStatus struct {
	JobID  int64  `json:"jobId"`
	Status string `json:"status"`
}

type DoneEvent struct {
	TotalSentences int               `json:"totalSentences"`
	Summary        string            `json:"summary,omitempty"`
	PendingJob     *PendingJobStatus `json:"pendingJob,omitempty"`
}

type PageChange struct {
	AtMs    int          `json:"atMs"`
	Line    string       `json:"line"`
	Content *ContextNode `json:"content,omitempty"`
}

type JourneyPage struct {
	AtMs          int          `json:"atMs"`
	Title         string       `json:"title"`
	Address       string       `json:"address"`
	PassedThrough bool         `json:"passedThrough,omitempty"`
	Content       *ContextNode `json:"content,omitempty"`
	Changes       []PageChange `json:"changes,omitempty"`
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
