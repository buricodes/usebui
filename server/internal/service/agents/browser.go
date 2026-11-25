package agents

import (
	"encoding/json"
	"time"

	"server-bui/internal/models"
	"server-bui/internal/prompt"
	"server-bui/internal/service/anthropic"
)

const (
	browserCallTimeout  = 90 * time.Second
	browserBatchTimeout = 150 * time.Second
	shotMediaType       = "image/jpeg"
)

func (r *runner) browse(use toolUse) anthropic.ContentBlock {
	var args struct {
		Op models.AgentBrowserOp `json:"op"`
	}
	_ = json.Unmarshal(use.Input, &args)
	if !r.svc.hub.watched(r.st.id) {
		return anthropic.ToolResult(use.ID, prompt.AgentBrowserOffline, true)
	}
	reply := make(chan models.AgentCallResult, 1)
	r.calls.Store(use.ID, reply)
	defer r.calls.Delete(use.ID)
	r.emit(models.AgentEvent{Kind: models.AgentEventKindBrowser, Call: &models.AgentCall{ID: use.ID, Op: args.Op, Args: use.Input}})
	timeout := browserCallTimeout
	if args.Op == models.AgentBrowserOpBatch {
		timeout = browserBatchTimeout
	}
	timer := time.NewTimer(timeout)
	defer timer.Stop()
	select {
	case result := <-reply:
		return browserResult(use.ID, result)
	case <-timer.C:
		return anthropic.ToolResult(use.ID, prompt.AgentBrowserTimeout, true)
	case <-r.ctx.Done():
		return anthropic.ToolResult(use.ID, prompt.AgentStoppedResult, true)
	}
}

func (r *runner) deliver(result models.AgentCallResult) bool {
	waiting, ok := r.calls.Load(result.CallID)
	if !ok {
		return false
	}
	select {
	case waiting.(chan models.AgentCallResult) <- result:
		return true
	default:
		return false
	}
}

func browserResult(id string, result models.AgentCallResult) anthropic.ContentBlock {
	text := result.Text
	if result.Context != nil {
		text += "\n\n" + prompt.FormatBrowserContext(*result.Context)
	}
	if result.Image == "" {
		return anthropic.ToolResult(id, text, false)
	}
	raw, err := json.Marshal(map[string]any{
		"type":        "tool_result",
		"tool_use_id": id,
		"content": []any{
			anthropic.Text(text),
			anthropic.Base64Image(shotMediaType, result.Image),
		},
	})
	if err != nil {
		return anthropic.ToolResult(id, text, false)
	}
	return anthropic.ContentBlock{Type: "tool_result", Raw: raw}
}

func closeDangling(st *state) {
	last := len(st.history) - 1
	if last < 0 || st.history[last].Role != "assistant" || st.question != nil {
		return
	}
	var results []anthropic.ContentBlock
	for _, use := range toolUses(st.history[last].Content) {
		results = append(results, anthropic.ToolResult(use.ID, prompt.AgentCallCutOff, true))
	}
	if len(results) > 0 {
		st.appendUser(results...)
	}
}
