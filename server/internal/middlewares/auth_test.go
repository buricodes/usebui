package middlewares

import (
	"context"
	"errors"
	"io"
	"log/slog"
	"net/http"
	"os"
	"testing"
	"time"

	"github.com/jackc/pgx/v5"

	"server-bui/global"
	"server-bui/internal/repo"
)

func TestMain(m *testing.M) {
	global.Logger = slog.New(slog.NewTextHandler(io.Discard, nil))
	os.Exit(m.Run())
}

func found(_ context.Context, _ string) (repo.User, error) { return repo.User{ID: 7}, nil }

func missing(_ context.Context, _ string) (repo.User, error) { return repo.User{}, pgx.ErrNoRows }

func failing(_ context.Context, _ string) (repo.User, error) {
	return repo.User{}, errors.New("dial tcp: lookup neon: no such host")
}

func TestUserForTellsAnOutageFromAStranger(t *testing.T) {
	cases := []struct {
		name   string
		lookup userLookup
		sync   userLookup
		status int
	}{
		{"known user", found, failing, http.StatusOK},
		{"database down", failing, found, http.StatusServiceUnavailable},
		{"new user synced from clerk", missing, found, http.StatusOK},
		{"nobody clerk knows", missing, failing, http.StatusUnauthorized},
	}
	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			_, status, _ := userFor(context.Background(), tc.lookup, tc.sync, "user_1")
			if status != tc.status {
				t.Fatalf("status %d, want %d", status, tc.status)
			}
		})
	}
}

func TestAuthorizedPartyMatchesClerk(t *testing.T) {
	accepts := acceptsParty(map[string]bool{"chrome-extension://bui": true})
	cases := map[string]bool{
		"chrome-extension://bui": true,
		"":                       true,
		"https://evil.example":   false,
	}
	for azp, want := range cases {
		if accepts(azp) != want {
			t.Fatalf("azp %q accepted %v, want %v", azp, !want, want)
		}
	}
}

func TestLimiterRefillsOverTime(t *testing.T) {
	l := &limiter{buckets: map[string]bucket{}}
	rule := allowance{perMinute: 6, burst: 2}
	now := time.Unix(0, 0)
	for range 2 {
		if !l.allow("u", rule, now) {
			t.Fatal("the burst was refused")
		}
	}
	if l.allow("u", rule, now) {
		t.Fatal("went past the burst")
	}
	if !l.allow("other", rule, now) {
		t.Fatal("one user's limit held back another")
	}
	if !l.allow("u", rule, now.Add(10*time.Second)) {
		t.Fatal("did not refill after ten seconds")
	}
}

func TestPanelHasTheTightestAllowance(t *testing.T) {
	if allowanceFor("/api/v1/panel").perMinute >= allowanceFor("/api/v1/annotate").perMinute {
		t.Fatal("panel should be limited harder than annotate")
	}
	if allowanceFor("/api/v1/memories") != steadyAllowance {
		t.Fatal("other routes should use the steady allowance")
	}
}
