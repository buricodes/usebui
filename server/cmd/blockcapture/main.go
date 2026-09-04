package main

import (
	"context"
	"crypto/rand"
	"encoding/hex"
	"encoding/json"
	"fmt"
	"os"
	"strings"

	"server-bui/internal/models"
	"server-bui/internal/prompt"
	"server-bui/internal/service/ai"
	"server-bui/internal/uicomponent"
	"server-bui/pkg/setting"
)

func newID() string {
	buf := make([]byte, 8)
	rand.Read(buf)
	return hex.EncodeToString(buf)
}

func mustJSON(v any) string {
	b, _ := json.Marshal(v)
	return string(b)
}

func main() {
	ctx := models.BrowserContext{
		URL:   "https://app.example.com/workspace",
		Title: "Fern Cloud — Workspace Overview",
		Page: models.PageInfo{
			Headings: []string{"Storage", "Storage by project", "Requests this month", "Setup checklist"},
		},
		PrimaryContent: "Storage: 42.7 GB used of 100 GB (43%). Breakdown: Documents 18.2 GB, Media 15.5 GB, Backups 9.0 GB. Requests this month, daily: Mon 120, Tue 210, Wed 180, Thu 340, Fri 290. Setup checklist: Create account (done), Connect desktop sync client (done), Invite teammates (active, 9 of 14 seats filled), Enable SSO (pending).",
	}

	message := "What's my current storage, request volume, and setup progress looking like?"

	composed := prompt.ComposeActionPrompt(message, ctx, "", nil, nil, nil, nil, nil, nil, nil, false)

	provider := ai.NewClaudeCLIProvider(setting.ClaudeSettings{
		Binary:         "claude",
		TimeoutSeconds: 90,
		MaxConcurrent:  1,
	})

	content, err := provider.Complete(context.Background(), prompt.ActionSystemInstruction, composed, prompt.ActionResponseSchema, nil)
	if err != nil {
		fmt.Fprintln(os.Stderr, "error:", err)
		os.Exit(1)
	}

	fmt.Fprintln(os.Stderr, "--- raw model content ---")
	fmt.Fprintln(os.Stderr, content)
	fmt.Fprintln(os.Stderr, "--- end raw ---")
	fmt.Fprintln(os.Stderr, "")

	start := strings.IndexByte(content, '{')
	end := strings.LastIndexByte(content, '}')
	if start == -1 || end == -1 {
		fmt.Fprintln(os.Stderr, "no JSON object found in output")
		os.Exit(1)
	}

	var parsed struct {
		Type    string                      `json:"type"`
		Text    string                      `json:"text"`
		Blocks  []models.UIBlockInstruction `json:"blocks"`
		Summary string                      `json:"summary"`
	}
	if err := json.Unmarshal([]byte(content[start:end+1]), &parsed); err != nil {
		fmt.Fprintln(os.Stderr, "json parse failed:", err)
		os.Exit(1)
	}

	fmt.Printf("event: reply.sentence\ndata: %s\n\n", mustJSON(map[string]any{"index": 0, "text": parsed.Text}))

	for _, b := range parsed.Blocks {
		id := newID()
		switch b.Kind {
		case "component":
			spec, ok := uicomponent.Lookup(b.Component)
			if !ok {
				fmt.Fprintf(os.Stderr, "unregistered component: %s\n", b.Component)
				continue
			}
			normalized, err := spec.Validate(b.Data)
			if err != nil {
				fmt.Fprintf(os.Stderr, "validation failed for %s: %v\n", b.Component, err)
				continue
			}
			fmt.Printf("event: ui.block\ndata: %s\n\n", mustJSON(models.UIBlockEvent{ID: id, Kind: "component", Component: b.Component, Data: normalized, Caption: b.Caption}))
		case "text":
			if b.Text == "" {
				fmt.Fprintln(os.Stderr, "empty text block, skipping")
				continue
			}
			fmt.Printf("event: ui.block\ndata: %s\n\n", mustJSON(models.UIBlockEvent{ID: id, Kind: "text", Text: b.Text}))
		default:
			fmt.Fprintf(os.Stderr, "unrecognized block kind: %s\n", b.Kind)
			continue
		}
		fmt.Printf("event: ui.reveal\ndata: %s\n\n", mustJSON(models.UIRevealEvent{ID: id}))
	}
}
