package models

type TranscriptionResponse struct {
	Text         string `json:"text"`
	LanguageCode string `json:"languageCode"`
}

type RealtimeTokenResponse struct {
	Token string `json:"token"`
}
