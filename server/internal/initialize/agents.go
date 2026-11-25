package initialize

import (
	"os"

	"server-bui/global"
	"server-bui/internal/repo"
	"server-bui/internal/service/agents"
)

func Agents(queries *repo.Queries) *agents.Service {
	return agents.NewService(os.Getenv("ANTHROPIC_API_KEY"), queries, global.Config.Agents)
}
