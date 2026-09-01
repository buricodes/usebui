package initialize

import (
	"server-bui/global"
	"server-bui/internal/service/ai"
)

func AIProviders() map[string]ai.Provider {
	return map[string]ai.Provider{
		"claude-cli": ai.NewClaudeCLIProvider(global.Config.Claude),
	}
}
