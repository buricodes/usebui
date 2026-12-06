package anthropic

import (
	"encoding/json"
	"strings"
)

type CacheControl struct {
	Type string `json:"type"`
	TTL  string `json:"ttl,omitempty"`
}

var Ephemeral = &CacheControl{Type: "ephemeral"}

func CacheFor(ttl string) *CacheControl {
	if ttl == "1h" {
		return &CacheControl{Type: "ephemeral", TTL: "1h"}
	}
	return Ephemeral
}

type ImageSource struct {
	Type      string `json:"type"`
	MediaType string `json:"media_type"`
	Data      string `json:"data"`
}

type ContentBlock struct {
	Type         string          `json:"type"`
	Text         string          `json:"text,omitempty"`
	Source       *ImageSource    `json:"source,omitempty"`
	ToolUseID    string          `json:"tool_use_id,omitempty"`
	Content      string          `json:"content,omitempty"`
	IsError      bool            `json:"is_error,omitempty"`
	CacheControl *CacheControl   `json:"cache_control,omitempty"`
	Raw          json.RawMessage `json:"-"`
}

func (b ContentBlock) MarshalJSON() ([]byte, error) {
	if len(b.Raw) > 0 {
		return withCacheControl(b.Raw, b.CacheControl)
	}
	type plain ContentBlock
	return json.Marshal(plain(b))
}

func (b *ContentBlock) UnmarshalJSON(data []byte) error {
	var head struct {
		Type string `json:"type"`
	}
	if err := json.Unmarshal(data, &head); err != nil {
		return err
	}
	*b = ContentBlock{Type: head.Type, Raw: append(json.RawMessage(nil), data...)}
	return nil
}

func withCacheControl(raw json.RawMessage, cache *CacheControl) ([]byte, error) {
	if cache == nil {
		return raw, nil
	}
	var fields map[string]json.RawMessage
	if err := json.Unmarshal(raw, &fields); err != nil {
		return nil, err
	}
	encoded, err := json.Marshal(cache)
	if err != nil {
		return nil, err
	}
	fields["cache_control"] = encoded
	return json.Marshal(fields)
}

func ToolResult(toolUseID, content string, isError bool) ContentBlock {
	return ContentBlock{Type: "tool_result", ToolUseID: toolUseID, Content: content, IsError: isError}
}

func Text(text string) ContentBlock {
	return ContentBlock{Type: "text", Text: text}
}

func Base64Image(mediaType, data string) ContentBlock {
	return ContentBlock{Type: "image", Source: &ImageSource{Type: "base64", MediaType: mediaType, Data: data}}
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
	Model        string            `json:"model"`
	MaxTokens    int               `json:"max_tokens"`
	System       []ContentBlock    `json:"system,omitempty"`
	Messages     []Message         `json:"messages"`
	Thinking     *Thinking         `json:"thinking,omitempty"`
	OutputConfig *OutputConfig     `json:"output_config,omitempty"`
	Tools        []json.RawMessage `json:"tools,omitempty"`
	ToolChoice   json.RawMessage   `json:"tool_choice,omitempty"`
	Stream       bool              `json:"stream"`
	Betas        []string          `json:"-"`
}

type ServerToolUse struct {
	WebSearchRequests int `json:"web_search_requests"`
	WebFetchRequests  int `json:"web_fetch_requests"`
}

type Block struct {
	Type  string
	Start json.RawMessage
	Input string
}

type Usage struct {
	InputTokens              int            `json:"input_tokens"`
	OutputTokens             int            `json:"output_tokens"`
	CacheCreationInputTokens int            `json:"cache_creation_input_tokens"`
	CacheReadInputTokens     int            `json:"cache_read_input_tokens"`
	CacheCreation            *CacheCreation `json:"cache_creation,omitempty"`
	ServerToolUse            *ServerToolUse `json:"server_tool_use,omitempty"`
}

type CacheCreation struct {
	FiveMinutes int `json:"ephemeral_5m_input_tokens"`
	OneHour     int `json:"ephemeral_1h_input_tokens"`
}

type Result struct {
	Text        string
	Blocks      []ContentBlock
	StopReason  string
	Usage       Usage
	FirstTextMs int64
	ModelMs     int64
}

const (
	StopMaxTokens = "max_tokens"
	StopRefusal   = "refusal"
	StopToolUse   = "tool_use"
	StopCutOff    = "cut_off"
)

type streamDelta struct {
	Type        string          `json:"type"`
	Text        string          `json:"text"`
	Thinking    string          `json:"thinking"`
	Signature   string          `json:"signature"`
	Citation    json.RawMessage `json:"citation"`
	PartialJSON string          `json:"partial_json"`
	StopReason  string          `json:"stop_reason"`
}

type streamEvent struct {
	Type         string          `json:"type"`
	Index        int             `json:"index"`
	ContentBlock json.RawMessage `json:"content_block"`
	Delta        *streamDelta    `json:"delta"`
	Error        *struct {
		Type    string `json:"type"`
		Message string `json:"message"`
	} `json:"error"`
	Message *struct {
		Usage *Usage `json:"usage"`
	} `json:"message"`
	Usage *Usage `json:"usage"`
}

type responseBlock struct {
	Type string `json:"type"`
	Text string `json:"text"`
}

type response struct {
	Content    []json.RawMessage `json:"content"`
	StopReason string            `json:"stop_reason"`
	Usage      Usage             `json:"usage"`
}

func SupportsEffort(model string) bool {
	return !strings.HasPrefix(model, "claude-haiku-4")
}

func (u Usage) searches() int {
	if u.ServerToolUse == nil {
		return 0
	}
	return u.ServerToolUse.WebSearchRequests
}

func (u Usage) fetches() int {
	if u.ServerToolUse == nil {
		return 0
	}
	return u.ServerToolUse.WebFetchRequests
}

func (u Usage) merge(final Usage) Usage {
	u.OutputTokens = final.OutputTokens
	u.InputTokens = max(u.InputTokens, final.InputTokens)
	u.CacheCreationInputTokens = max(u.CacheCreationInputTokens, final.CacheCreationInputTokens)
	u.CacheReadInputTokens = max(u.CacheReadInputTokens, final.CacheReadInputTokens)
	if final.ServerToolUse != nil {
		u.ServerToolUse = final.ServerToolUse
	}
	if final.CacheCreation != nil {
		u.CacheCreation = final.CacheCreation
	}
	return u
}
