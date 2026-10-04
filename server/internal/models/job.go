package models

import "encoding/json"

type JobStatusResponse struct {
	ID        int64           `json:"id"`
	AgentName AgentName       `json:"agentName"`
	Type      TaskType        `json:"type"`
	Status    JobStatus       `json:"status"`
	Result    json.RawMessage `json:"result"`
	Error     string          `json:"error"`
	Progress  json.RawMessage `json:"progress"`
}
