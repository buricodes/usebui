package models

import "server-bui/pkg/apperr"

type ErrorEvent struct {
	Stage       ErrorStage `json:"stage"`
	Message     string     `json:"message"`
	apperr.Info `tstype:",extends"`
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

type ResearchedPage struct {
	URL   string `json:"url"`
	Title string `json:"title"`
	Text  string `json:"text"`
}
