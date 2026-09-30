package initialize

import (
	"os"

	"server-bui/global"
	"server-bui/internal/service/ai"
	"server-bui/pkg/setting"
)

func AIProviders() map[string]ai.Provider {
	return map[string]ai.Provider{
		ai.ProviderClaudeCLI:     ai.NewClaudeCLIProvider(global.Config.Claude),
		ai.ProviderClaudeAPI:     ai.NewClaudeAPIProvider(os.Getenv("ANTHROPIC_API_KEY"), global.Config.Anthropic),
		ai.ProviderClaudeAPIFast: ai.NewClaudeAPIProvider(os.Getenv("ANTHROPIC_API_KEY"), fastAnthropic()),
	}
}

func fastAnthropic() setting.AnthropicSettings {
	fast := global.Config.Anthropic
	if fast.FastModel != "" {
		fast.Model = fast.FastModel
	}
	fast.Effort = ""
	return fast
}

func Acknowledgment() *ai.AcknowledgmentService {
	return ai.NewAcknowledgmentService(os.Getenv("ANTHROPIC_API_KEY"), fastAnthropic().Model, global.Config.Acknowledgment)
}

func Annotate() *ai.AnnotateService {
	return ai.NewAnnotateService(os.Getenv("ANTHROPIC_API_KEY"), global.Config.Annotate)
}

func Jev() *ai.JevService {
	return ai.NewJevService(os.Getenv("OPEN_ROUTER_KEY"), global.Config.Jev)
}
