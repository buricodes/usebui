package user

import (
	"context"
	"strings"
	"testing"

	"github.com/jackc/pgx/v5"

	"server-bui/internal/models"
	"server-bui/internal/repo"
	"server-bui/pkg/ttlcache"
)

type fakeUsers struct {
	rows []repo.User
}

func (f *fakeUsers) find(match func(repo.User) bool) (repo.User, error) {
	for _, row := range f.rows {
		if match(row) {
			return row, nil
		}
	}
	return repo.User{}, pgx.ErrNoRows
}

func (f *fakeUsers) GetUserByClerkID(_ context.Context, clerkID string) (repo.User, error) {
	return f.find(func(u repo.User) bool { return u.ClerkID == clerkID })
}

func (f *fakeUsers) GetOldestUserByEmail(_ context.Context, email string) (repo.User, error) {
	return f.find(func(u repo.User) bool { return strings.EqualFold(u.Email, email) })
}

func (f *fakeUsers) RelinkUser(_ context.Context, arg repo.RelinkUserParams) (repo.User, error) {
	for i := range f.rows {
		if f.rows[i].ID == arg.ID {
			f.rows[i].ClerkID = arg.ClerkID
			return f.rows[i], nil
		}
	}
	return repo.User{}, pgx.ErrNoRows
}

func (f *fakeUsers) UpsertUser(_ context.Context, arg repo.UpsertUserParams) (repo.User, error) {
	if row, err := f.GetUserByClerkID(context.Background(), arg.ClerkID); err == nil {
		return row, nil
	}
	row := repo.User{ID: int64(len(f.rows) + 1), ClerkID: arg.ClerkID, Email: arg.Email}
	f.rows = append(f.rows, row)
	return row, nil
}

func serviceWith(users *fakeUsers, clerkHas bool) *UserService {
	return &UserService{
		queries:      users,
		cache:        ttlcache.New[string, repo.User](userCacheTTL, userCacheMaxEntries),
		syncFailures: ttlcache.New[string, struct{}](syncFailureTTL, userCacheMaxEntries),
		clerkHas:     func(context.Context, string) bool { return clerkHas },
	}
}

func signUp(clerkID, email string) models.ClerkUserData {
	return models.ClerkUserData{ID: clerkID, EmailAddresses: []models.ClerkEmailAddress{{EmailAddress: email}}}
}

func TestAReturningEmailGetsItsOldRecordBack(t *testing.T) {
	users := &fakeUsers{rows: []repo.User{{ID: 7, ClerkID: "user_old", Email: "Aman@Example.com"}}}
	got, err := serviceWith(users, false).UpsertFromClerk(context.Background(), signUp("user_new", "aman@example.com"))
	if err != nil || got.ID != 7 || len(users.rows) != 1 {
		t.Fatalf("got %+v (%v), rows %d; want the old record 7 reused", got, err, len(users.rows))
	}
}

func TestALiveAccountIsNeverTakenOver(t *testing.T) {
	users := &fakeUsers{rows: []repo.User{{ID: 7, ClerkID: "user_old", Email: "aman@example.com"}}}
	got, _ := serviceWith(users, true).UpsertFromClerk(context.Background(), signUp("user_new", "aman@example.com"))
	if got.ID == 7 || users.rows[0].ClerkID != "user_old" {
		t.Fatalf("took over a live account: %+v", got)
	}
}

func TestANewEmailGetsANewRecord(t *testing.T) {
	users := &fakeUsers{rows: []repo.User{{ID: 7, ClerkID: "user_old", Email: "someone@example.com"}}}
	got, _ := serviceWith(users, false).UpsertFromClerk(context.Background(), signUp("user_new", "aman@example.com"))
	if got.ID == 7 || len(users.rows) != 2 {
		t.Fatalf("got %+v, want a new record", got)
	}
}
