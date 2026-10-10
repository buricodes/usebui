package models

type PageSection struct {
	Heading string `json:"heading,omitempty"`
	Text    string `json:"text"`
}

type PageTable struct {
	Caption string     `json:"caption,omitempty"`
	Columns []string   `json:"columns"`
	Rows    [][]string `json:"rows"`
	Total   int        `json:"total"`
}

type PageImage struct {
	Src    string `json:"src"`
	Alt    string `json:"alt,omitempty"`
	Near   string `json:"near,omitempty"`
	Link   string `json:"link,omitempty"`
	Width  int    `json:"width"`
	Height int    `json:"height"`
}

type PageLink struct {
	Text string `json:"text"`
	Href string `json:"href"`
}

type PageRead struct {
	URL       string        `json:"url"`
	Title     string        `json:"title"`
	Site      string        `json:"site,omitempty"`
	Icon      string        `json:"icon,omitempty"`
	Sections  []PageSection `json:"sections"`
	Tables    []PageTable   `json:"tables"`
	Images    []PageImage   `json:"images"`
	Links     []PageLink    `json:"links,omitempty"`
	Truncated bool          `json:"truncated,omitempty"`
}
