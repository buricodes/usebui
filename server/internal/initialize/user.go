package initialize

import (
	"github.com/jackc/pgx/v5/pgxpool"

	"server-bui/internal/repo"
	"server-bui/internal/service/user"
)

func UserService(pool *pgxpool.Pool) *user.Service {
	return user.NewService(repo.New(pool))
}
