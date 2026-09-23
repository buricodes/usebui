package initialize

import (
	"os"

	"server-bui/global"
	"server-bui/internal/service/ai"
)

func AIProviders() map[string]ai.Provider {
	return map[string]ai.Provider{
		"claude-cli": ai.NewClaudeCLIProvider(global.Config.Claude),
		"claude-api": ai.NewClaudeAPIProvider(os.Getenv("ANTHROPIC_API_KEY"), global.Config.Anthropic),
	}
}

func Acknowledgment() *ai.AcknowledgmentService {
	return ai.NewAcknowledgmentService(os.Getenv("ANTHROPIC_API_KEY"), global.Config.Anthropic.Model, global.Config.Acknowledgment)
}

func Annotate() *ai.AnnotateService {
	return ai.NewAnnotateService(os.Getenv("ANTHROPIC_API_KEY"), global.Config.Annotate)
}

func Jev() *ai.JevService {
	return ai.NewJevService(os.Getenv("OPEN_ROUTER_KEY"), global.Config.Jev)
}
