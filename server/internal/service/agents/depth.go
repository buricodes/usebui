package agents

import (
	"cmp"
	"encoding/json"
	"time"

	"server-bui/internal/models"
	"server-bui/internal/panel"
	"server-bui/pkg/setting"
)

type profile struct {
	model       string
	effort      string
	maxTokens   int
	maxSteps    int
	wall        time.Duration
	tools       []json.RawMessage
	betas       []string
	researchers int
	researcher  researcherProfile
}

type researcherProfile struct {
	model     string
	effort    string
	maxTokens int
	tools     []json.RawMessage
	betas     []string
}

var depths = []models.AgentDepth{models.AgentDepthQuick, models.AgentDepthCompare, models.AgentDepthDeep}

func profilesFrom(cfg setting.AgentsSettings) map[models.AgentDepth]profile {
	profiles := make(map[models.AgentDepth]profile, len(depths))
	for _, depth := range depths {
		profiles[depth] = profileFrom(cfg, cfg.Depths[string(depth)])
	}
	return profiles
}

func profileFrom(cfg setting.AgentsSettings, over setting.AgentDepthSettings) profile {
	limits := panel.WebLimits{
		Searches:    cmp.Or(over.WebSearches, cfg.WebSearches),
		Fetches:     cmp.Or(over.WebFetches, cfg.WebFetches),
		FetchTokens: cfg.WebFetchTokens,
	}
	tools, betas := buildTools(limits, over.Researchers)
	return profile{
		model:       cmp.Or(over.Model, cfg.Model),
		effort:      cmp.Or(over.Effort, cfg.Effort),
		maxTokens:   cmp.Or(over.MaxTokens, cfg.MaxTokens),
		maxSteps:    cmp.Or(over.MaxSteps, cfg.MaxSteps),
		wall:        time.Duration(cmp.Or(over.WallMinutes, cfg.WallMinutes)) * time.Minute,
		tools:       tools,
		betas:       betas,
		researchers: over.Researchers,
		researcher:  researcherFrom(cfg),
	}
}

func researcherFrom(cfg setting.AgentsSettings) researcherProfile {
	own := cfg.Researcher
	tools, betas := panel.WebTools(panel.WebLimits{
		Searches:    cmp.Or(own.WebSearches, cfg.WebSearches),
		Fetches:     cmp.Or(own.WebFetches, cfg.WebFetches),
		FetchTokens: cfg.WebFetchTokens,
	})
	return researcherProfile{
		model:     cmp.Or(own.Model, cfg.Model),
		effort:    cmp.Or(own.Effort, cfg.Effort),
		maxTokens: cmp.Or(own.MaxTokens, cfg.MaxTokens),
		tools:     tools,
		betas:     betas,
	}
}

func allowedDepth(asked models.AgentDepth, fullReports bool) models.AgentDepth {
	switch {
	case asked == models.AgentDepthDeep && !fullReports:
		return models.AgentDepthCompare
	case asked == models.AgentDepthQuick || asked == models.AgentDepthDeep:
		return asked
	default:
		return models.AgentDepthCompare
	}
}

func (s *Service) profileFor(depth models.AgentDepth) profile {
	if p, ok := s.profiles[depth]; ok {
		return p
	}
	return s.profiles[models.AgentDepthCompare]
}
