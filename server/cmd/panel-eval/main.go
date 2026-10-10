package main

import (
	"context"
	"encoding/json"
	"flag"
	"fmt"
	"log"
	"os"
	"path/filepath"
	"time"

	"server-bui/global"
	"server-bui/internal/initialize"
	"server-bui/internal/models"
	"server-bui/internal/service/panel"
	"server-bui/pkg/utils"
)

type evalEvent struct {
	AtMs  int64  `json:"atMs"`
	Event string `json:"event"`
	Data  any    `json:"data"`
}

type evalResult struct {
	Parts     []json.RawMessage               `json:"parts"`
	Citations map[string]models.PanelCitation `json:"citations"`
	Events    []evalEvent                     `json:"events"`
}

func loadPayload(pagePath, fixturePath, goal string) models.PanelPayload {
	var payload models.PanelPayload
	if fixturePath != "" {
		readJSON(fixturePath, &payload)
	} else {
		readJSON(pagePath, &payload.Page)
	}
	if goal != "" {
		payload.Goal = goal
	}
	if payload.Goal == "" {
		log.Fatal("a goal is needed: pass -goal or a fixture that has one")
	}
	return payload
}

func readJSON(path string, dst any) {
	raw, err := os.ReadFile(path)
	if err != nil {
		log.Fatalf("reading %s: %v", path, err)
	}
	if err := json.Unmarshal(raw, dst); err != nil {
		log.Fatalf("decoding %s: %v", path, err)
	}
}

func main() {
	pagePath := flag.String("page", "", "a PageRead JSON file, as written by pnpm page-read")
	fixturePath := flag.String("fixture", "", "a saved panel payload.json")
	goal := flag.String("goal", "", "what the user wants in the panel")
	linked := flag.String("linked", "", "a JSON array of linked pages read in the browser, for the second call")
	out := flag.String("out", "", "where to write the parts (default logs/panel-eval/<time>.json)")
	flag.Parse()

	utils.LoadDotEnv(".env")
	initialize.LoadConfig("config/config.yaml")
	initialize.LoadLogger()
	payload := loadPayload(*pagePath, *fixturePath, *goal)
	if *linked != "" {
		readJSON(*linked, &payload.Linked)
	}

	service := panel.NewService(initialize.AI().Panel, panel.WebLimitsFrom(global.Config.Panel))
	start := time.Now()
	result := evalResult{Citations: map[string]models.PanelCitation{}}
	deltas := 0
	record := func(event models.PanelEventName, data any) {
		result.Events = append(result.Events, evalEvent{AtMs: time.Since(start).Milliseconds(), Event: string(event), Data: data})
	}
	stats, err := service.Build(context.Background(), payload, panel.Sink{
		Activity: func(text string) {
			fmt.Printf("%6dms  activity: %s\n", time.Since(start).Milliseconds(), text)
			record(models.PanelEventNameActivity, models.PanelActivityEvent{Text: text})
		},
		Web: func(pages []models.PanelCitation) {
			record(models.PanelEventNameWeb, models.PanelWebEvent{Pages: pages})
		},
		Read: func(pages []models.PanelCitation) {
			for _, page := range pages {
				fmt.Printf("%6dms  read %s %s\n", time.Since(start).Milliseconds(), page.ID, page.URL)
			}
			record(models.PanelEventNameRead, models.PanelReadEvent{Pages: pages})
		},
		Start: func(index int, kind models.PanelPartKind) {
			fmt.Printf("%6dms  start %d %s\n", time.Since(start).Milliseconds(), index, kind)
			record(models.PanelEventNameStart, models.PanelStartEvent{Index: index, Kind: kind})
		},
		Delta: func(index int, part json.RawMessage, citations []models.PanelCitation) {
			deltas++
			record(models.PanelEventNameDelta, models.PanelPartEvent{Index: index, Part: part, Citations: citations})
		},
		Part: func(index int, part json.RawMessage, citations []models.PanelCitation) {
			fmt.Printf("%6dms  %s\n", time.Since(start).Milliseconds(), part)
			record(models.PanelEventNamePart, models.PanelPartEvent{Index: index, Part: part, Citations: citations})
			result.Parts = append(result.Parts, part)
			for _, citation := range citations {
				result.Citations[citation.ID] = citation
			}
		},
	})
	if err != nil {
		log.Fatalf("panel failed: %v", err)
	}
	record(models.PanelEventNameDone, models.PanelDoneEvent{Parts: stats.Parts, Dropped: stats.Dropped})

	path := *out
	if path == "" {
		path = filepath.Join(global.Config.Logging.Dir, "panel-eval", time.Now().Format("20060102-150405")+".json")
	}
	encoded, _ := json.MarshalIndent(result, "", "  ")
	if err := os.MkdirAll(filepath.Dir(path), 0o755); err != nil {
		log.Fatal(err)
	}
	if err := os.WriteFile(path, encoded, 0o644); err != nil {
		log.Fatal(err)
	}
	fmt.Printf("\n%d deltas, %d web searches, %d web fetches, %d input and %d output tokens\n", deltas, stats.Searches, stats.Fetches, stats.InputTokens, stats.OutputTokens)
	fmt.Printf("%d parts, %d dropped, first token %dms, first part %dms after %d chars, all %dms\nwritten to %s\n",
		stats.Parts, stats.Dropped, stats.FirstTokenMs, stats.FirstPartMs, stats.SkippedChars, time.Since(start).Milliseconds(), path)
}
