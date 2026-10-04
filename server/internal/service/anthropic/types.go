package anthropic

import "encoding/json"

type CacheControl struct {
	Type string `json:"type"`
}

var Ephemeral = &CacheControl{Type: "ephemeral"}

type ImageSource struct {
	Type      string `json:"type"`
	MediaType string `json:"media_type"`
	Data      string `json:"data"`
}

type ContentBlock struct {
	Type         string        `json:"type"`
	Text         string        `json:"text,omitempty"`
	Source       *ImageSource  `json:"source,omitempty"`
	CacheControl *CacheControl `json:"cache_control,omitempty"`
}

func Text(text string) ContentBlock {
	return ContentBlock{Type: "text", Text: text}
}

func CachedText(text string) ContentBlock {
	return ContentBlock{Type: "text", Text: text, CacheControl: Ephemeral}
}

type Message struct {
	Role    string         `json:"role"`
	Content []ContentBlock `json:"content"`
}

func UserMessage(content ...ContentBlock) []Message {
	return []Message{{Role: "user", Content: content}}
}

type Thinking struct {
	Type string `json:"type"`
}

type OutputConfig struct {
	Effort string        `json:"effort,omitempty"`
	Format *OutputFormat `json:"format,omitempty"`
}

type OutputFormat struct {
	Type   string          `json:"type"`
	Schema json.RawMessage `json:"schema"`
}

type Request struct {
	Model        string         `json:"model"`
	MaxTokens    int            `json:"max_tokens"`
	System       []ContentBlock `json:"system,omitempty"`
	Messages     []Message      `json:"messages"`
	Thinking     *Thinking      `json:"thinking,omitempty"`
	OutputConfig *OutputConfig  `json:"output_config,omitempty"`
	Stream       bool           `json:"stream"`
}

type Usage struct {
	InputTokens              int `json:"input_tokens"`
	OutputTokens             int `json:"output_tokens"`
	CacheCreationInputTokens int `json:"cache_creation_input_tokens"`
	CacheReadInputTokens     int `json:"cache_read_input_tokens"`
}

type Result struct {
	Text        string
	StopReason  string
	Usage       Usage
	FirstTextMs int64
	ModelMs     int64
}

const (
	StopMaxTokens = "max_tokens"
	StopRefusal   = "refusal"
)

type streamEvent struct {
	Type  string `json:"type"`
	Delta *struct {
		Type       string `json:"type"`
		Text       string `json:"text"`
		StopReason string `json:"stop_reason"`
	} `json:"delta"`
	Error *struct {
		Type    string `json:"type"`
		Message string `json:"message"`
	} `json:"error"`
	Message *struct {
		Usage *Usage `json:"usage"`
	} `json:"message"`
	Usage *Usage `json:"usage"`
}

type response struct {
	Content []struct {
		Type string `json:"type"`
		Text string `json:"text"`
	} `json:"content"`
	StopReason string `json:"stop_reason"`
	Usage      Usage  `json:"usage"`
}
