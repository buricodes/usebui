package models

import "encoding/json"

type CompletionRequest struct {
	Provider          string          `json:"provider" binding:"required"`
	SystemInstruction string          `json:"systemInstruction"`
	Message           string          `json:"message" binding:"required"`
	Format            json.RawMessage `json:"format,omitempty"`
}
