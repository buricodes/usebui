package initialize

import (
	"os"

	"server-bui/global"
	"server-bui/internal/service/act"
	"server-bui/internal/service/brain"
	"server-bui/internal/service/claudecli"
	"server-bui/internal/service/elevenlabs"
	"server-bui/internal/service/speech"
	"server-bui/pkg/setting"
)

func ActBrain() brain.Brain {
	cfg := global.Config.Act
	if cfg.Brain == setting.ActBrainAPI {
		return brain.NewAPI(os.Getenv("ANTHROPIC_API_KEY"), cfg)
	}
	return claudecli.New(cfg)
}

func Act(speaker speech.Synthesizer) *act.Service {
	cfg := global.Config.Act
	if elevenLabs, ok := speaker.(*elevenlabs.Client); ok {
		speaker = elevenLabs.WithSpeechModel(cfg.TTSModel)
	}
	return act.NewService(ActBrain(), speaker, cfg.MaxRounds, cfg.TTSConcurrency)
}
