package initialize

import (
	"server-bui/global"
	"server-bui/internal/service/ai"
)

func AIService() *ai.Service {
	providers := map[string]ai.Provider{
		"claude-cli": ai.NewClaudeCLIProvider(global.Config.Claude),
		"ollama":     ai.NewOllamaProvider(global.Config.Ollama),
	}
	return ai.NewService(providers)
}
