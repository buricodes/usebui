package models

import (
	"encoding/json"
	"time"
)

type AgentStartRequest struct {
	Task  string     `json:"task" binding:"required,max=6000"`
	Label string     `json:"label" binding:"required,max=80"`
	Page  string     `json:"page,omitempty" binding:"max=600"`
	Depth AgentDepth `json:"depth,omitempty" binding:"omitempty,oneof=quick compare deep"`
}

type AgentTellRequest struct {
	Text string `json:"text" binding:"required,max=4000"`
}

type AgentPlanStep struct {
	Step   string          `json:"step"`
	Status AgentStepStatus `json:"status"`
}

type AgentQuestion struct {
	Text    string   `json:"text"`
	Choices []string `json:"choices,omitempty"`
}

type AgentJob struct {
	ID        string          `json:"id"`
	Label     string          `json:"label"`
	Task      string          `json:"task"`
	Depth     AgentDepth      `json:"depth"`
	Status    AgentStatus     `json:"status"`
	Plan      []AgentPlanStep `json:"plan"`
	Question  *AgentQuestion  `json:"question,omitempty"`
	Result    string          `json:"result,omitempty"`
	Error     string          `json:"error,omitempty"`
	CreatedAt time.Time       `json:"createdAt"`
	UpdatedAt time.Time       `json:"updatedAt"`
}

type AgentJobList struct {
	Jobs []AgentJob `json:"jobs"`
}

type AgentEvent struct {
	Seq      int             `json:"seq"`
	Kind     AgentEventKind  `json:"kind"`
	Text     string          `json:"text,omitempty"`
	Plan     []AgentPlanStep `json:"plan,omitempty"`
	Question *AgentQuestion  `json:"question,omitempty"`
	Status   AgentStatus     `json:"status,omitempty"`
	Call     *AgentCall      `json:"call,omitempty"`
	Images   []AgentImage    `json:"images,omitempty"`
}

type AgentImage struct {
	Src   string `json:"src"`
	Title string `json:"title"`
	URL   string `json:"url"`
}

type AgentCall struct {
	ID   string          `json:"id"`
	Op   AgentBrowserOp  `json:"op"`
	Args json.RawMessage `json:"args" tstype:"{ [key: string]: unknown }"`
}

type AgentCallResult struct {
	CallID  string          `json:"callId" binding:"required,max=100"`
	Text    string          `json:"text" binding:"max=20000"`
	Context *BrowserContext `json:"context,omitempty"`
	Image   string          `json:"image,omitempty" binding:"max=3000000"`
}
