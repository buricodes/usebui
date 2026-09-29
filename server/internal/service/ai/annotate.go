package ai

import (
	"bufio"
	"bytes"
	"context"
	"encoding/base64"
	"encoding/json"
	"fmt"
	"net/http"
	"strings"
	"time"

	"server-bui/global"
	"server-bui/pkg/setting"

	"server-bui/pkg/apperr"
)

type AnnotateService struct {
	apiKey            string
	readerModel       string
	explainerModel    string
	frameModel        string
	frames            bool
	freehand          bool
	explainerThinking bool
	effort            string
	disableThinking   bool
	verifyPlacement   bool
	maxTokens         int
	timeout           time.Duration
	sem               chan struct{}
	client            *http.Client
}

type AnnotateImage struct {
	Data      []byte
	MediaType string
}

type AnnotateCall struct {
	Label  string
	Model  string
	System string
	Text   string
	Image  *AnnotateImage
	Think  bool
}

func NewAnnotateService(apiKey string, cfg setting.AnnotateSettings) *AnnotateService {
	return &AnnotateService{
		apiKey:            apiKey,
		readerModel:       cfg.Model,
		explainerModel:    cfg.ExplainerModel,
		frameModel:        cfg.FrameModel,
		frames:            cfg.Frames,
		freehand:          cfg.Freehand,
		explainerThinking: cfg.ExplainerThinking,
		effort:            cfg.Effort,
		disableThinking:   cfg.DisableThinking,
		verifyPlacement:   cfg.VerifyPlacement,
		maxTokens:         cfg.MaxTokens,
		timeout:           time.Duration(cfg.TimeoutSeconds) * time.Second,
		sem:               make(chan struct{}, cfg.MaxConcurrent),
		client:            &http.Client{},
	}
}

func (s *AnnotateService) Available() bool {
	return s.apiKey != ""
}

func (s *AnnotateService) ReaderModel() string {
	return s.readerModel
}

func (s *AnnotateService) ExplainerModel() string {
	return s.explainerModel
}

func (s *AnnotateService) FrameModel() string {
	return s.frameModel
}

func (s *AnnotateService) ExplainerThinking() bool {
	return s.explainerThinking
}

func (s *AnnotateService) FreehandEnabled() bool {
	return s.freehand
}

func (s *AnnotateService) FramesEnabled() bool {
	return s.frames && s.frameModel != ""
}

func (s *AnnotateService) VerifyPlacement() bool {
	return s.verifyPlacement
}

type visionImageSource struct {
	Type      string `json:"type"`
	MediaType string `json:"media_type"`
	Data      string `json:"data"`
}

type visionContentBlock struct {
	Type         string                 `json:"type"`
	Text         string                 `json:"text,omitempty"`
	Source       *visionImageSource     `json:"source,omitempty"`
	CacheControl *claudeAPICacheControl `json:"cache_control,omitempty"`
}

type visionMessage struct {
	Role    string               `json:"role"`
	Content []visionContentBlock `json:"content"`
}

type visionOutputConfig struct {
	Effort string `json:"effort,omitempty"`
}

type visionThinking struct {
	Type string `json:"type"`
}

type visionRequest struct {
	Model        string               `json:"model"`
	MaxTokens    int                  `json:"max_tokens"`
	System       []visionContentBlock `json:"system"`
	Messages     []visionMessage      `json:"messages"`
	OutputConfig *visionOutputConfig  `json:"output_config,omitempty"`
	Thinking     *visionThinking      `json:"thinking,omitempty"`
	Stream       bool                 `json:"stream"`
}

type visionStreamEvent struct {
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
		Usage *claudeAPIUsage `json:"usage"`
	} `json:"message"`
	Usage *claudeAPIUsage `json:"usage"`
}

func (s *AnnotateService) Call(ctx context.Context, call AnnotateCall, onDelta func(string)) (string, error) {
	release, err := acquireSemaphore(ctx, s.sem)
	if err != nil {
		return "", err
	}
	defer release()

	timeoutCtx, cancel := context.WithTimeout(ctx, s.timeout)
	defer cancel()

	content := []visionContentBlock{}
	if call.Image != nil {
		content = append(content, visionContentBlock{
			Type: "image",
			Source: &visionImageSource{
				Type:      "base64",
				MediaType: call.Image.MediaType,
				Data:      base64.StdEncoding.EncodeToString(call.Image.Data),
			},
			CacheControl: &claudeAPICacheControl{Type: "ephemeral"},
		})
	}
	content = append(content, visionContentBlock{Type: "text", Text: call.Text})

	reqBody := visionRequest{
		Model:     call.Model,
		MaxTokens: s.maxTokens,
		System: []visionContentBlock{{
			Type:         "text",
			Text:         call.System,
			CacheControl: &claudeAPICacheControl{Type: "ephemeral"},
		}},
		Messages: []visionMessage{{Role: "user", Content: content}},
		Stream:   true,
	}
	if s.effort != "" {
		reqBody.OutputConfig = &visionOutputConfig{Effort: s.effort}
	}
	if s.disableThinking && !call.Think {
		reqBody.Thinking = &visionThinking{Type: "disabled"}
	}

	payload, err := json.Marshal(reqBody)
	if err != nil {
		return "", fmt.Errorf("annotate: encoding request: %w", err)
	}

	httpReq, err := http.NewRequestWithContext(timeoutCtx, http.MethodPost, claudeAPIBaseURL, bytes.NewReader(payload))
	if err != nil {
		return "", fmt.Errorf("annotate: building request: %w", err)
	}
	setClaudeAPIHeaders(httpReq, s.apiKey)

	callStart := time.Now()
	resp, err := s.client.Do(httpReq)
	if err != nil {
		return "", apperr.Transport(apperr.ProviderAnthropic, err)
	}
	defer resp.Body.Close()

	if resp.StatusCode != http.StatusOK {
		return "", readClaudeAPIError(resp)
	}

	var text strings.Builder
	var usage claudeAPIUsage
	var stopReason string
	var firstTextMs int64 = -1
	scanner := bufio.NewScanner(resp.Body)
	scanner.Buffer(make([]byte, 0, 64*1024), 1024*1024)
	for scanner.Scan() {
		data, ok := strings.CutPrefix(scanner.Text(), "data: ")
		if !ok {
			continue
		}
		var event visionStreamEvent
		if err := json.Unmarshal([]byte(data), &event); err != nil {
			continue
		}
		switch event.Type {
		case "error":
			if event.Error != nil {
				return "", fmt.Errorf("annotate: model reported an error: %s: %s", event.Error.Type, event.Error.Message)
			}
		case "message_start":
			if event.Message != nil && event.Message.Usage != nil {
				usage.InputTokens = event.Message.Usage.InputTokens
				usage.CacheReadInputTokens = event.Message.Usage.CacheReadInputTokens
				usage.CacheCreationInputTokens = event.Message.Usage.CacheCreationInputTokens
			}
		case "content_block_delta":
			if event.Delta != nil && event.Delta.Type == "text_delta" {
				if firstTextMs < 0 {
					firstTextMs = time.Since(callStart).Milliseconds()
				}
				text.WriteString(event.Delta.Text)
				if onDelta != nil {
					onDelta(event.Delta.Text)
				}
			}
		case "message_delta":
			if event.Delta != nil && event.Delta.StopReason != "" {
				stopReason = event.Delta.StopReason
			}
			if event.Usage != nil {
				usage.OutputTokens = event.Usage.OutputTokens
			}
		}
	}
	if err := scanner.Err(); err != nil {
		return "", fmt.Errorf("annotate: reading stream: %w", err)
	}

	global.Logger.Info("annotate model done",
		"call", call.Label,
		"model", call.Model,
		"firstTextMs", firstTextMs,
		"modelMs", time.Since(callStart).Milliseconds(),
		"stopReason", stopReason,
		"inputTokens", usage.InputTokens,
		"cacheReadInputTokens", usage.CacheReadInputTokens,
		"cacheCreationInputTokens", usage.CacheCreationInputTokens,
		"outputTokens", usage.OutputTokens,
	)

	if stopReason == "refusal" {
		return "", fmt.Errorf("annotate: model declined the request")
	}
	return text.String(), nil
}
