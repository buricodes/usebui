package models

import (
	"encoding/json"
	"fmt"
	"strings"

	"server-bui/pkg/apperr"
)

type TranscriptEvent struct {
	Text string `json:"text"`
}

type ReplySentenceEvent struct {
	Index int      `json:"index"`
	Text  string   `json:"text"`
	Refs  []string `json:"refs,omitempty"`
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
	Type        TurnType    `json:"type"`
	Text        string      `json:"text,omitempty"`
	Goal        string      `json:"goal,omitempty"`
	Synonyms    []string    `json:"synonyms,omitempty"`
	Values      TextValues  `json:"values,omitempty"`
	FinalAction FinalAction `json:"finalAction,omitempty"`
	Mode        TurnMode    `json:"mode,omitempty"`
	AnswerAfter string      `json:"answerAfter,omitempty"`
	URL         string      `json:"url,omitempty"`
	Refs        RefList     `json:"refs,omitempty"`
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
	FollowUp          *TaskFollowUp      `json:"followUp,omitempty"`
}

type TaskFollowUp struct {
	Question string           `json:"question"`
	Kind     FollowUpKind     `json:"kind,omitempty"`
	Pages    []ResearchedPage `json:"pages,omitempty"`
}

type RefList []string

func (r *RefList) UnmarshalJSON(raw []byte) error {
	var listed []string
	if err := json.Unmarshal(raw, &listed); err == nil {
		*r = listed
		return nil
	}
	var joined string
	if err := json.Unmarshal(raw, &joined); err != nil {
		return err
	}
	*r = strings.FieldsFunc(joined, func(c rune) bool { return c == ' ' || c == ',' })
	return nil
}

type TextValues map[string]string

func (v *TextValues) UnmarshalJSON(raw []byte) error {
	var named map[string]string
	if err := json.Unmarshal(raw, &named); err == nil {
		*v = named
		return nil
	}
	var listed []struct {
		Name string `json:"name"`
		Text string `json:"text"`
	}
	if err := json.Unmarshal(raw, &listed); err != nil {
		return err
	}
	*v = make(TextValues, len(listed))
	for _, entry := range listed {
		(*v)[entry.Name] = entry.Text
	}
	return nil
}

func (b *UIBlockInstruction) UnmarshalJSON(raw []byte) error {
	type plain UIBlockInstruction
	var decoded plain
	if err := json.Unmarshal(raw, &decoded); err != nil {
		return err
	}
	var encoded string
	if json.Unmarshal(decoded.Data, &encoded) == nil {
		if strings.TrimSpace(encoded) == "" {
			decoded.Data = nil
			*b = UIBlockInstruction(decoded)
			return nil
		}
		if !json.Valid([]byte(encoded)) {
			return fmt.Errorf("block data is not JSON")
		}
		decoded.Data = json.RawMessage(encoded)
	}
	*b = UIBlockInstruction(decoded)
	return nil
}

type ResearchedPage struct {
	URL   string `json:"url"`
	Title string `json:"title"`
	Text  string `json:"text"`
}
