package agents

import (
	"context"
	"encoding/json"
	"strings"
	"testing"

	"server-bui/internal/models"
	"server-bui/pkg/setting"
)

func depthSettings() setting.AgentsSettings {
	cfg := testSettings()
	cfg.WebSearches, cfg.WebFetches = 8, 5
	cfg.Depths = map[string]setting.AgentDepthSettings{
		"quick": {WebSearches: 3, MaxSteps: 4},
		"deep":  {Model: "claude-sonnet-5-5", MaxTokens: 32000, WebSearches: 14},
	}
	return cfg
}

func searchLimit(t *testing.T, p profile) int {
	t.Helper()
	for _, raw := range p.tools {
		var tool struct {
			Name    string `json:"name"`
			MaxUses int    `json:"max_uses"`
		}
		_ = json.Unmarshal(raw, &tool)
		if tool.Name == "web_search" {
			return tool.MaxUses
		}
	}
	t.Fatal("no web_search tool")
	return 0
}

func TestEachDepthGetsItsOwnBudgetAndFallsBackToTheBase(t *testing.T) {
	profiles := profilesFrom(depthSettings())

	quick, compare, deep := profiles[models.AgentDepthQuick], profiles[models.AgentDepthCompare], profiles[models.AgentDepthDeep]
	if searchLimit(t, quick) != 3 || quick.maxSteps != 4 || quick.model != "claude-haiku-5-5" {
		t.Fatalf("quick %+v", quick)
	}
	if searchLimit(t, compare) != 8 || compare.maxSteps != 10 {
		t.Fatalf("compare should be the base settings: %+v", compare)
	}
	if searchLimit(t, deep) != 14 || deep.model != "claude-sonnet-5-5" || deep.maxTokens != 32000 {
		t.Fatalf("deep %+v", deep)
	}
}

func TestDeepNeedsFullReportsAndUnknownDepthsAreCompare(t *testing.T) {
	cases := []struct {
		asked models.AgentDepth
		full  bool
		want  models.AgentDepth
	}{
		{models.AgentDepthDeep, true, models.AgentDepthDeep},
		{models.AgentDepthDeep, false, models.AgentDepthCompare},
		{models.AgentDepthQuick, false, models.AgentDepthQuick},
		{"", true, models.AgentDepthCompare},
		{"huge", true, models.AgentDepthCompare},
	}
	for _, c := range cases {
		if got := allowedDepth(c.asked, c.full); got != c.want {
			t.Errorf("allowedDepth(%q, %v) = %q, want %q", c.asked, c.full, got, c.want)
		}
	}
}

func TestADeepJobRunsOnTheDeepModelAndKeepsItsDepth(t *testing.T) {
	model := &fakeModel{}
	st := newFakeStore()
	svc := newService(model, st, depthSettings())
	job, err := svc.Start(context.Background(), 7, models.AgentStartRequest{Task: "grid storage report", Label: "Grid storage", Depth: models.AgentDepthDeep})
	if err != nil {
		t.Fatal(err)
	}
	waitForStatus(t, st, job.ID, "done")

	if job.Depth != models.AgentDepthDeep || st.job(job.ID).Depth != "deep" {
		t.Fatalf("depth not kept: job %q row %q", job.Depth, st.job(job.ID).Depth)
	}
	first := model.asked[0]
	brief, _ := json.Marshal(first.Messages[0].Content)
	if first.Model != "claude-sonnet-5-5" || !strings.Contains(string(brief), "Depth: deep") {
		t.Fatalf("model %q brief %s", first.Model, brief)
	}
}
