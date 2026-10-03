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

type TurnAction struct {
	Type        TurnType          `json:"type"`
	Text        string            `json:"text,omitempty"`
	Goal        string            `json:"goal,omitempty"`
	Synonyms    []string          `json:"synonyms,omitempty"`
	Values      map[string]string `json:"values,omitempty"`
	FinalAction FinalAction       `json:"finalAction,omitempty"`
	Mode        TurnMode          `json:"mode,omitempty"`
}

type ActionEvent struct {
	TurnAction `tstype:",extends"`
	AgentName  AgentName `json:"agentName,omitempty"`
	JobID      int64     `json:"jobId,omitempty"`
	TaskType   TaskType  `json:"taskType,omitempty"`
}

type ErrorEvent struct {
	Stage       ErrorStage `json:"stage"`
	Message     string     `json:"message"`
	apperr.Info `tstype:",extends"`
}

type UIBlockInstruction struct {
	Kind          BlockKind       `json:"kind"`
	Component     string          `json:"component,omitempty"`
	Data          json.RawMessage `json:"data,omitempty"`
	Caption       string          `json:"caption,omitempty"`
	Text          string          `json:"text,omitempty"`
	AfterSentence int             `json:"afterSentence"`
}

type UIBlockEvent struct {
	ID        string          `json:"id"`
	Kind      BlockKind       `json:"kind"`
	Component string          `json:"component,omitempty"`
	Data      json.RawMessage `json:"data,omitempty"`
	Caption   string          `json:"caption,omitempty"`
	Text      string          `json:"text,omitempty"`
}

type UIRevealEvent struct {
	ID string `json:"id"`
}

type PendingJobStatus struct {
	JobID  int64     `json:"jobId"`
	Status JobStatus `json:"status"`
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

type TurnPayload struct {
	Context           BrowserContext     `json:"context"`
	Transcript        string             `json:"transcript,omitempty"`
	ClientSttMs       int                `json:"clientSttMs,omitempty"`
	HistorySummary    string             `json:"historySummary,omitempty"`
	RecentTurns       []ConversationTurn `json:"recentTurns,omitempty"`
	LastInteraction   *LastInteraction   `json:"lastInteraction,omitempty"`
	GestureCandidates []GestureCandidate `json:"gestureCandidates,omitempty"`
	PendingReply      *PendingReply      `json:"pendingReply,omitempty"`
	PageChanges       []PageChange       `json:"pageChanges,omitempty"`
	Journey           []JourneyPage      `json:"journey,omitempty"`
	Proactive         bool               `json:"proactive,omitempty"`
	PendingJobID      int64              `json:"pendingJobId,omitempty"`
}
