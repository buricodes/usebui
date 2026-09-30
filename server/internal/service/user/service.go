package user

import (
	"context"
	"time"

	"github.com/jackc/pgx/v5/pgtype"

	"server-bui/internal/models"
	"server-bui/internal/repo"
	"server-bui/pkg/ttlcache"
)

const (
	userCacheTTL        = 60 * time.Second
	userCacheMaxEntries = 1000
)

type UserService struct {
	queries *repo.Queries
	cache   *ttlcache.Cache[string, repo.User]
}

func NewUserService(queries *repo.Queries) *UserService {
	return &UserService{queries: queries, cache: ttlcache.New[string, repo.User](userCacheTTL, userCacheMaxEntries)}
}

func (s *UserService) UpsertFromClerk(ctx context.Context, data models.ClerkUserData) (repo.User, error) {
	defer s.cache.Delete(data.ID)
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

func (s *UserService) GetByClerkIDCached(ctx context.Context, clerkID string) (repo.User, error) {
	if user, ok := s.cache.Get(clerkID); ok {
		return user, nil
	}
	user, err := s.GetByClerkID(ctx, clerkID)
	if err != nil {
		return repo.User{}, err
	}
	s.cache.Put(clerkID, user)
	return user, nil
}

func toText(s *string) pgtype.Text {
	if s == nil {
		return pgtype.Text{}
	}
	return pgtype.Text{String: *s, Valid: true}
}
