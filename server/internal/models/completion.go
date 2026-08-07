package models

type CompletionRequest struct {
	Provider string `json:"provider" binding:"required"`
	Message  string `json:"message" binding:"required"`
}
