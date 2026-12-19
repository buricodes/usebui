package models

type RealtimeTokenResponse struct {
	Token    string `json:"token"`
	Provider string `json:"provider" tstype:"Provider"`
}

type TranscribeRequest struct {
	Audio       string `json:"audio" binding:"required"`
	ContentType string `json:"contentType" binding:"required"`
}

type TranscribeResponse struct {
	Transcript string `json:"transcript"`
}
