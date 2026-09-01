package user

import (
	"context"

	"github.com/jackc/pgx/v5/pgtype"

	"server-bui/internal/models"
	"server-bui/internal/repo"
)

type UserService struct {
	queries *repo.Queries
}

func NewUserService(queries *repo.Queries) *UserService {
	return &UserService{queries: queries}
}

func (s *UserService) UpsertFromClerk(ctx context.Context, data models.ClerkUserData) (repo.User, error) {
	return s.queries.UpsertUser(ctx, repo.UpsertUserParams{
		ClerkID:   data.ID,
		Email:     data.PrimaryEmail(),
		FirstName: toText(data.FirstName),
		LastName:  toText(data.LastName),
		ImageUrl:  toText(data.ImageURL),
	})
}

func (s *UserService) GetByClerkID(ctx context.Context, clerkID string) (repo.User, error) {
	return s.queries.GetUserByClerkID(ctx, clerkID)
}

func toText(s *string) pgtype.Text {
	if s == nil {
		return pgtype.Text{}
	}
	return pgtype.Text{String: *s, Valid: true}
}
