package initialize

import (
	"github.com/jackc/pgx/v5/pgxpool"

	"server-bui/internal/repo"
	"server-bui/internal/service/ai"
	"server-bui/internal/service/job"
)

func JobService(pool *pgxpool.Pool, aiService *ai.Service) *job.Service {
	return job.NewService(repo.New(pool), aiService)
}
