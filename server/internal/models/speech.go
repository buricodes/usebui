package models

type SpeechRequest struct {
	Text   string `json:"text" binding:"required,max=1000"`
	Stream bool   `json:"stream,omitempty"`
}
