package models

type SpeechRequest struct {
	Provider string `json:"provider"`
	Text     string `json:"text" binding:"required"`
	Voice    string `json:"voice"`
}
