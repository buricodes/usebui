package claudecli

import (
	"slices"
	"sync"
	"time"
)

const (
	warmMissNone    = "none"
	warmMissArgs    = "args changed"
	warmMissExpired = "expired"
	warmMissExited  = "exited"
)

type warmEntry struct {
	args    []string
	child   child
	spawned time.Time
	timer   *time.Timer
}

type warmPool struct {
	mu     sync.Mutex
	byUser map[int64]*warmEntry
	spawn  spawner
	ttl    time.Duration
	limit  int
	now    func() time.Time
	closed bool
}

func newWarmPool(spawn spawner, ttl time.Duration, limit int) *warmPool {
	return &warmPool{byUser: map[int64]*warmEntry{}, spawn: spawn, ttl: ttl, limit: limit, now: time.Now}
}

func (p *warmPool) prepare(user int64, args []string) error {
	if !p.wantsSpawn(user, args) {
		return nil
	}
	spawned, err := p.spawn(args)
	if err != nil {
		return err
	}
	p.keep(user, args, spawned)
	return nil
}

func (p *warmPool) wantsSpawn(user int64, args []string) bool {
	p.mu.Lock()
	defer p.mu.Unlock()
	if p.closed {
		return false
	}
	if current, ok := p.byUser[user]; ok {
		if p.missReason(current, args) == "" {
			return false
		}
		p.drop(user, current)
	}
	return len(p.byUser) < p.limit
}

func (p *warmPool) keep(user int64, args []string, spawned child) {
	p.mu.Lock()
	defer p.mu.Unlock()
	if current, ok := p.byUser[user]; ok {
		p.drop(user, current)
	}
	if p.closed || len(p.byUser) >= p.limit {
		spawned.kill()
		return
	}
	entry := &warmEntry{args: slices.Clone(args), child: spawned, spawned: p.now()}
	entry.timer = time.AfterFunc(p.ttl, func() { p.expire(user, entry) })
	p.byUser[user] = entry
}

func (p *warmPool) take(user int64, args []string) (child, string) {
	p.mu.Lock()
	defer p.mu.Unlock()
	entry, ok := p.byUser[user]
	if !ok {
		return nil, warmMissNone
	}
	if reason := p.missReason(entry, args); reason != "" {
		p.drop(user, entry)
		return nil, reason
	}
	entry.timer.Stop()
	delete(p.byUser, user)
	return entry.child, ""
}

func (p *warmPool) missReason(entry *warmEntry, args []string) string {
	switch {
	case !slices.Equal(entry.args, args):
		return warmMissArgs
	case p.now().Sub(entry.spawned) >= p.ttl:
		return warmMissExpired
	case entry.child.hasExited():
		return warmMissExited
	}
	return ""
}

func (p *warmPool) expire(user int64, entry *warmEntry) {
	p.mu.Lock()
	defer p.mu.Unlock()
	if p.byUser[user] == entry {
		p.drop(user, entry)
	}
}

func (p *warmPool) drop(user int64, entry *warmEntry) {
	entry.timer.Stop()
	entry.child.kill()
	delete(p.byUser, user)
}

func (p *warmPool) close() {
	p.mu.Lock()
	defer p.mu.Unlock()
	p.closed = true
	for user, entry := range p.byUser {
		p.drop(user, entry)
	}
}

func (p *warmPool) size() int {
	p.mu.Lock()
	defer p.mu.Unlock()
	return len(p.byUser)
}
