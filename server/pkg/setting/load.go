package setting

import (
	"bytes"
	"errors"
	"fmt"
	"os"

	"gopkg.in/yaml.v3"
)

func Load(path string) (*Config, error) {
	data, err := os.ReadFile(path)
	if err != nil {
		return nil, fmt.Errorf("reading config file %s: %w", path, err)
	}

	var cfg Config
	decoder := yaml.NewDecoder(bytes.NewReader(data))
	decoder.KnownFields(true)
	if err := decoder.Decode(&cfg); err != nil {
		return nil, fmt.Errorf("parsing config file %s: %w", path, err)
	}

	if brain := os.Getenv("ACT_BRAIN"); brain != "" {
		cfg.Act.Brain = brain
	}
	// The CLI brain only works on a laptop signed in to Claude Code: on the live server every question would fail.
	if os.Getenv("APP_ENV") == EnvProduction && cfg.Act.Brain == ActBrainClaudeCLI {
		return nil, errors.New("act.brain is claude-cli on the live server: set ACT_BRAIN=api")
	}

	if err := cfg.Validate(); err != nil {
		return nil, fmt.Errorf("invalid config file %s: %w", path, err)
	}

	return &cfg, nil
}

func (c *Config) Validate() error {
	var problems []error
	positive := func(name string, value int) {
		if value <= 0 {
			problems = append(problems, fmt.Errorf("%s must be greater than 0", name))
		}
	}
	required := func(name, value string) {
		if value == "" {
			problems = append(problems, fmt.Errorf("%s is required", name))
		}
	}

	positive("server.port", c.Server.Port)
	required("anthropic.model", c.Anthropic.Model)
	positive("anthropic.maxTokens", c.Anthropic.MaxTokens)
	positive("anthropic.timeoutSeconds", c.Anthropic.TimeoutSeconds)
	positive("anthropic.maxConcurrent", c.Anthropic.MaxConcurrent)
	required("elevenlabs.defaultVoiceId", c.ElevenLabs.DefaultVoiceID)
	required("elevenlabs.modelId", c.ElevenLabs.ModelID)
	positive("elevenlabs.timeoutSeconds", c.ElevenLabs.TimeoutSeconds)
	positive("elevenlabs.maxConcurrent", c.ElevenLabs.MaxConcurrent)
	required("stt.elevenlabs.modelId", c.STT.ElevenLabs.ModelID)
	positive("stt.elevenlabs.timeoutSeconds", c.STT.ElevenLabs.TimeoutSeconds)
	positive("stt.elevenlabs.maxConcurrent", c.STT.ElevenLabs.MaxConcurrent)
	required("deepgram.model", c.Deepgram.Model)
	required("deepgram.listenModel", c.Deepgram.ListenModel)
	positive("deepgram.tokenSeconds", c.Deepgram.TokenSeconds)
	positive("deepgram.timeoutSeconds", c.Deepgram.TimeoutSeconds)
	positive("deepgram.maxConcurrent", c.Deepgram.MaxConcurrent)
	positive("db.maxConns", int(c.DB.MaxConns))
	required("annotate.model", c.Annotate.Model)
	positive("annotate.maxTokens", c.Annotate.MaxTokens)
	positive("annotate.timeoutSeconds", c.Annotate.TimeoutSeconds)
	positive("annotate.maxConcurrent", c.Annotate.MaxConcurrent)
	required("panel.model", c.Panel.Model)
	positive("panel.maxTokens", c.Panel.MaxTokens)
	positive("panel.timeoutSeconds", c.Panel.TimeoutSeconds)
	positive("panel.maxConcurrent", c.Panel.MaxConcurrent)
	problems = append(problems, c.Act.validate()...)
	required("payments.returnUrl", c.Payments.ReturnURL)
	positive("payments.plans.free.questions", c.Payments.Plans.Free.Questions)
	positive("payments.plans.free.perDay", c.Payments.Plans.Free.PerDay)
	positive("payments.plans.plus.questions", c.Payments.Plans.Plus.Questions)
	positive("payments.plans.pro.questions", c.Payments.Plans.Pro.Questions)

	return errors.Join(problems...)
}

func (a ActSettings) validate() []error {
	var problems []error
	if a.Brain != ActBrainClaudeCLI && a.Brain != ActBrainAPI {
		problems = append(problems, fmt.Errorf("act.brain must be %s or %s", ActBrainClaudeCLI, ActBrainAPI))
	}
	if a.Model == "" {
		problems = append(problems, errors.New("act.model is required"))
	}
	if a.LiteModel == "" {
		problems = append(problems, errors.New("act.liteModel is required"))
	}
	for name, value := range map[string]int{
		"act.maxRounds":      a.MaxRounds,
		"act.maxTokens":      a.MaxTokens,
		"act.ttsConcurrency": a.TTSConcurrency,
		"act.timeoutSeconds": a.TimeoutSeconds,
		"act.maxConcurrent":  a.MaxConcurrent,
	} {
		if value <= 0 {
			problems = append(problems, fmt.Errorf("%s must be greater than 0", name))
		}
	}
	return problems
}
