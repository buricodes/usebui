package agents

import (
	"context"
	"encoding/json"
	"strings"
	"sync"
	"testing"

	"server-bui/internal/models"
	"server-bui/internal/prompt"
	"server-bui/internal/service/anthropic"
	"server-bui/pkg/setting"
)

type teamModel struct {
	lead    *fakeModel
	mu      sync.Mutex
	briefs  []string
	answers map[string]string
}

func (f *teamModel) Available() bool { return true }

func (f *teamModel) StreamBlocks(ctx context.Context, label string, req anthropic.Request, onText func(string), onBlock func(anthropic.Block)) (anthropic.Result, error) {
	if req.System[0].Text != prompt.ResearcherSystemInstruction {
		return f.lead.StreamBlocks(ctx, label, req, onText, onBlock)
	}
	brief := req.Messages[0].Content[0].Text
	f.mu.Lock()
	f.briefs = append(f.briefs, brief)
	f.mu.Unlock()
	for question, answer := range f.answers {
		if strings.Contains(brief, question) {
			encoded, _ := json.Marshal(map[string]string{"type": "text", "text": answer})
			return reply("end_turn", string(encoded)), nil
		}
	}
	return reply("end_turn", `{"type":"text","text":"Nothing found."}`), nil
}

func teamSettings() setting.AgentsSettings {
	cfg := depthSettings()
	cfg.Depths["deep"] = setting.AgentDepthSettings{Model: "claude-sonnet-5-5", Researchers: 2}
	cfg.Researcher = setting.AgentDepthSettings{Model: "claude-haiku-5-5", WebSearches: 4}
	return cfg
}

const researchCall = `{"type":"tool_use","id":"r1","name":"research","input":{"questions":[{"question":"How do flow batteries work?","focus":"chemistry, efficiency"},{"question":"What does pumped hydro cost?"},{"question":"A third question over the limit"}]}}`

func TestDeepResearchSendsQuestionsToResearchersAndReturnsTheirFindings(t *testing.T) {
	lead := &fakeModel{replies: []anthropic.Result{
		reply("tool_use", researchCall),
		reply("end_turn", `{"type":"text","text":"Grid storage is mostly pumped hydro.\n\n## Report"}`),
	}}
	team := &teamModel{lead: lead, answers: map[string]string{
		"flow batteries": "Vanadium flow cells, about 70% round trip [NREL](https://nrel.gov).",
		"pumped hydro":   "About $2,000 per kW [IRENA](https://irena.org).",
	}}
	st := newFakeStore()
	svc := newService(team, st, teamSettings())
	job, err := svc.Start(context.Background(), 7, models.AgentStartRequest{Task: "grid storage report", Label: "Grid storage", Depth: models.AgentDepthDeep})
	if err != nil {
		t.Fatal(err)
	}
	waitForStatus(t, st, job.ID, "done")

	if len(team.briefs) != 2 {
		t.Fatalf("want two researchers (the limit), got %d: %v", len(team.briefs), team.briefs)
	}
	for _, brief := range team.briefs {
		if !strings.Contains(brief, "grid storage report") {
			t.Fatalf("a researcher should know the report it serves: %q", brief)
		}
	}
	second := lead.calls()[1]
	encoded, _ := json.Marshal(second[len(second)-1].Content)
	for _, want := range []string{`"tool_use_id":"r1"`, "Vanadium flow cells", "per kW", "1. How do flow batteries work?"} {
		if !strings.Contains(string(encoded), want) {
			t.Fatalf("lead's next call should hold %q: %s", want, encoded)
		}
	}
}

func TestOnlyDeepGetsTheResearchTool(t *testing.T) {
	profiles := profilesFrom(teamSettings())
	has := func(p profile) bool {
		for _, raw := range p.tools {
			if strings.Contains(string(raw), `"name":"research"`) {
				return true
			}
		}
		return false
	}
	if !has(profiles[models.AgentDepthDeep]) || has(profiles[models.AgentDepthCompare]) || has(profiles[models.AgentDepthQuick]) {
		t.Fatal("the research tool belongs to deep only")
	}
}
