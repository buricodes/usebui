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
	positive("db.maxConns", int(c.DB.MaxConns))
	positive("turn.fillerDelaySeconds", c.Turn.FillerDelaySeconds)
	positive("turn.largeContextWarnBytes", c.Turn.LargeContextWarnBytes)
	positive("turn.journeyBudgetChars", c.Turn.JourneyBudgetChars)
	positive("acknowledgment.maxTokens", c.Acknowledgment.MaxTokens)
	positive("acknowledgment.holdMs", c.Acknowledgment.HoldMs)
	positive("acknowledgment.timeoutSeconds", c.Acknowledgment.TimeoutSeconds)
	positive("acknowledgment.maxConcurrent", c.Acknowledgment.MaxConcurrent)
	required("jev.model", c.Jev.Model)
	positive("jev.timeoutSeconds", c.Jev.TimeoutSeconds)
	positive("jev.maxConcurrent", c.Jev.MaxConcurrent)
	if c.Navigator.Mode == NavigatorAlways {
		required("navigator.model", c.Navigator.Model)
		positive("navigator.maxTokens", c.Navigator.MaxTokens)
		positive("navigator.timeoutSeconds", c.Navigator.TimeoutSeconds)
		positive("navigator.maxConcurrent", c.Navigator.MaxConcurrent)
	}
	required("annotate.model", c.Annotate.Model)
	positive("annotate.maxTokens", c.Annotate.MaxTokens)
	positive("annotate.timeoutSeconds", c.Annotate.TimeoutSeconds)
	positive("annotate.maxConcurrent", c.Annotate.MaxConcurrent)
	required("panel.model", c.Panel.Model)
	positive("panel.maxTokens", c.Panel.MaxTokens)
	positive("panel.timeoutSeconds", c.Panel.TimeoutSeconds)
	positive("panel.maxConcurrent", c.Panel.MaxConcurrent)
	required("payments.returnUrl", c.Payments.ReturnURL)
	positive("payments.plans.free.questions", c.Payments.Plans.Free.Questions)
	positive("payments.plans.free.perDay", c.Payments.Plans.Free.PerDay)
	positive("payments.plans.plus.questions", c.Payments.Plans.Plus.Questions)
	positive("payments.plans.pro.questions", c.Payments.Plans.Pro.Questions)

	return errors.Join(problems...)
}
