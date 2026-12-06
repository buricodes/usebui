package models

import "time"

type Memory struct {
	ID          int64             `json:"id"`
	Kind        MemoryKind        `json:"kind"`
	Personal    bool              `json:"personal"`
	Title       string            `json:"title"`
	Content     string            `json:"content"`
	Data        map[string]string `json:"data,omitempty"`
	Keywords    []string          `json:"keywords,omitempty"`
	SourceURL   string            `json:"sourceUrl,omitempty"`
	SourceTitle string            `json:"sourceTitle,omitempty"`
	CreatedAt   time.Time         `json:"createdAt"`
	UpdatedAt   time.Time         `json:"updatedAt"`
}

type MemoryList struct {
	Memories []Memory `json:"memories"`
}

type MemoryDraft struct {
	Kind     MemoryKind        `json:"kind"`
	Personal bool              `json:"personal"`
	Title    string            `json:"title"`
	Content  string            `json:"content"`
	Data     map[string]string `json:"data,omitempty"`
	Keywords []string          `json:"keywords,omitempty"`
}

type MemorySource struct {
	URL   string `json:"url,omitempty"`
	Title string `json:"title,omitempty"`
}
