package initialize

import (
	"github.com/jackc/pgx/v5/pgxpool"

	"server-bui/internal/repo"
	"server-bui/internal/service/ai"
	"server-bui/internal/service/job"
)

func JobService(pool *pgxpool.Pool, aiService *ai.AIService) *job.JobService {
	return job.NewJobService(repo.New(pool), aiService)
}
