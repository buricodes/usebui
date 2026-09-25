package models

import "encoding/json"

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

type TeachStep struct {
	Type        string `json:"type"`
	Target      string `json:"target,omitempty"`
	Explanation string `json:"explanation"`
}

type ActionEvent struct {
	Type      string      `json:"type"`
	Target    string      `json:"target,omitempty"`
	Value     string      `json:"value,omitempty"`
	Query     string      `json:"query,omitempty"`
	Text      string      `json:"text,omitempty"`
	Goal      string      `json:"goal,omitempty"`
	Synonyms  []string    `json:"synonyms,omitempty"`
	Plan      []string    `json:"plan,omitempty"`
	Steps     []TeachStep `json:"steps,omitempty"`
	Closing   string      `json:"closing,omitempty"`
	AgentName string      `json:"agentName,omitempty"`
	JobID     int64       `json:"jobId,omitempty"`
	TaskType  string      `json:"taskType,omitempty"`
}

type ErrorEvent struct {
	Stage   string `json:"stage"`
	Message string `json:"message"`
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
