package claudecli

import (
	"context"
	"errors"
	"testing"
	"time"
)

type fakeClock struct{ now time.Time }

func (c *fakeClock) tick(d time.Duration) { c.now = c.now.Add(d) }

type fakeChild struct {
	killed bool
	dead   bool
}

func (c *fakeChild) send(context.Context, []byte, func([]byte)) (string, error) { return "", nil }
func (c *fakeChild) kill()                                                      { c.killed = true }
func (c *fakeChild) hasExited() bool                                            { return c.dead }

type fakeSpawner struct {
	children []*fakeChild
	fail     bool
}

func (s *fakeSpawner) spawn([]string) (child, error) {
	if s.fail {
		return nil, errors.New("no binary")
	}
	c := &fakeChild{}
	s.children = append(s.children, c)
	return c, nil
}

func newTestPool() (*warmPool, *fakeSpawner, *fakeClock) {
	spawner := &fakeSpawner{}
	clock := &fakeClock{now: time.Unix(1_700_000_000, 0)}
	pool := newWarmPool(spawner.spawn, 90*time.Second, 2)
	pool.now = func() time.Time { return clock.now }
	return pool, spawner, clock
}

var actArgs = []string{"-p", "--no-session-persistence", "--model", "m"}

func TestWarmPoolHandsOverAMatchingProcess(t *testing.T) {
	pool, spawner, clock := newTestPool()
	defer pool.close()
	if err := pool.prepare(1, actArgs); err != nil {
		t.Fatal(err)
	}
	clock.tick(30 * time.Second)
	got, reason := pool.take(1, actArgs)
	if got != spawner.children[0] || reason != "" {
		t.Fatalf("want the warm child, got %v %q", got, reason)
	}
	if spawner.children[0].killed || pool.size() != 0 {
		t.Fatal("a used child is handed over, not killed or kept")
	}
	if _, reason := pool.take(1, actArgs); reason != warmMissNone {
		t.Fatalf("a child is used once: %q", reason)
	}
}

func TestWarmPoolMisses(t *testing.T) {
	cases := []struct {
		name   string
		setup  func(*fakeSpawner, *fakeClock)
		args   []string
		reason string
	}{
		{"args changed", func(*fakeSpawner, *fakeClock) {}, []string{"-p", "--model", "other"}, warmMissArgs},
		{"expired", func(_ *fakeSpawner, c *fakeClock) { c.tick(90 * time.Second) }, actArgs, warmMissExpired},
		{"exited", func(s *fakeSpawner, _ *fakeClock) { s.children[0].dead = true }, actArgs, warmMissExited},
	}
	for _, c := range cases {
		pool, spawner, clock := newTestPool()
		_ = pool.prepare(1, actArgs)
		c.setup(spawner, clock)
		got, reason := pool.take(1, c.args)
		if got != nil || reason != c.reason {
			t.Errorf("%s: got %v %q", c.name, got, reason)
		}
		if !spawner.children[0].killed || pool.size() != 0 {
			t.Errorf("%s: a missed child must be killed and dropped", c.name)
		}
		pool.close()
	}
}

func TestWarmPoolOnePerUser(t *testing.T) {
	pool, spawner, clock := newTestPool()
	defer pool.close()
	_ = pool.prepare(1, actArgs)
	_ = pool.prepare(1, actArgs)
	if len(spawner.children) != 1 {
		t.Fatal("a still valid warm child is kept, not respawned")
	}
	clock.tick(90 * time.Second)
	_ = pool.prepare(1, actArgs)
	if len(spawner.children) != 2 || !spawner.children[0].killed || pool.size() != 1 {
		t.Fatal("an expired child is replaced")
	}
	_ = pool.prepare(2, actArgs)
	if pool.size() != 2 {
		t.Fatal("other users keep their own")
	}
}

func TestWarmPoolExpiryCloseAndSpawnFailure(t *testing.T) {
	pool, spawner, _ := newTestPool()
	_ = pool.prepare(1, actArgs)
	pool.expire(1, pool.byUser[1])
	if !spawner.children[0].killed || pool.size() != 0 {
		t.Fatal("expiry kills the warm child")
	}
	_ = pool.prepare(2, actArgs)
	pool.close()
	if !spawner.children[1].killed || pool.size() != 0 {
		t.Fatal("close kills everything")
	}
	if _ = pool.prepare(3, actArgs); pool.size() != 0 {
		t.Fatal("no new children after close")
	}
	failing, broken, _ := newTestPool()
	broken.fail = true
	if err := failing.prepare(1, actArgs); err == nil || failing.size() != 0 {
		t.Fatal("a failed spawn leaves nothing behind")
	}
}

func TestWarmPoolKeepsNoMoreThanItsLimit(t *testing.T) {
	pool, spawner, _ := newTestPool()
	defer pool.close()
	for user := range int64(3) {
		if err := pool.prepare(user, actArgs); err != nil {
			t.Fatal(err)
		}
	}
	if pool.size() != 2 || len(spawner.children) != 2 {
		t.Fatalf("pool %d, spawned %d, want both capped at 2", pool.size(), len(spawner.children))
	}
}
