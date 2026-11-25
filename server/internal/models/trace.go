package models

type TraceRequest struct {
	TaskID string `json:"taskId" binding:"required"`
	Event  string `json:"event" binding:"required"`
	Text   string `json:"text"`
}
