package initialize

import (
	"github.com/jackc/pgx/v5/pgxpool"

	"server-bui/internal/repo"
	"server-bui/internal/service/user"
)

func UserService(pool *pgxpool.Pool) *user.UserService {
	return user.NewUserService(repo.New(pool))
}
