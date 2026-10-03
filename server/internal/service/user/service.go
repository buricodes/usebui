package user

import (
	"context"
	"errors"
	"time"

	"github.com/clerk/clerk-sdk-go/v2"
	clerkuser "github.com/clerk/clerk-sdk-go/v2/user"
	"github.com/jackc/pgx/v5/pgtype"

	"server-bui/internal/models"
	"server-bui/internal/repo"
	"server-bui/pkg/ttlcache"
)

const (
	userCacheTTL        = 60 * time.Second
	userCacheMaxEntries = 1000
	syncFailureTTL      = 30 * time.Second
)

var ErrClerkSyncRecentlyFailed = errors.New("user: fetching this user from clerk failed recently")

type UserService struct {
	queries      *repo.Queries
	cache        *ttlcache.Cache[string, repo.User]
	syncFailures *ttlcache.Cache[string, struct{}]
}

func NewUserService(queries *repo.Queries) *UserService {
	return &UserService{
		queries:      queries,
		cache:        ttlcache.New[string, repo.User](userCacheTTL, userCacheMaxEntries),
		syncFailures: ttlcache.New[string, struct{}](syncFailureTTL, userCacheMaxEntries),
	}
}

func (s *UserService) SyncFromClerk(ctx context.Context, clerkID string) (repo.User, error) {
	if _, failed := s.syncFailures.Get(clerkID); failed {
		return repo.User{}, ErrClerkSyncRecentlyFailed
	}
	fetched, err := clerkuser.Get(ctx, clerkID)
	if err != nil {
		s.syncFailures.Put(clerkID, struct{}{})
		return repo.User{}, err
	}
	return s.UpsertFromClerk(ctx, clerkUserData(fetched))
}

func clerkUserData(u *clerk.User) models.ClerkUserData {
	data := models.ClerkUserData{ID: u.ID, FirstName: u.FirstName, LastName: u.LastName, ImageURL: u.ImageURL}
	for _, address := range u.EmailAddresses {
		entry := models.ClerkEmailAddress{EmailAddress: address.EmailAddress}
		if u.PrimaryEmailAddressID != nil && address.ID == *u.PrimaryEmailAddressID {
			data.EmailAddresses = append([]models.ClerkEmailAddress{entry}, data.EmailAddresses...)
			continue
		}
		data.EmailAddresses = append(data.EmailAddresses, entry)
	}
	return data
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
