package claudecli

import (
	"bufio"
	"bytes"
	"context"
	"io"
	"os/exec"
	"sync"
	"syscall"
)

const (
	maxOutputLineBytes = 16 << 20
	maxStderrBytes     = 4 << 10
	lineBuffer         = 64
)

type child interface {
	send(ctx context.Context, stdin []byte, onLine func([]byte)) (string, error)
	kill()
	hasExited() bool
}

type spawner func(args []string) (child, error)

type process struct {
	binary string
	dir    string
	env    []string
}

type limitedBuffer struct {
	mu sync.Mutex
	bytes.Buffer
}

func (b *limitedBuffer) Write(p []byte) (int, error) {
	b.mu.Lock()
	defer b.mu.Unlock()
	if room := maxStderrBytes - b.Len(); room > 0 {
		b.Buffer.Write(p[:min(room, len(p))])
	}
	return len(p), nil
}

func (b *limitedBuffer) String() string {
	b.mu.Lock()
	defer b.mu.Unlock()
	return b.Buffer.String()
}

type liveChild struct {
	cmd      *exec.Cmd
	stdin    io.WriteCloser
	stderr   *limitedBuffer
	lines    chan []byte
	exited   chan struct{}
	killed   chan struct{}
	killOnce sync.Once
	waitOnce sync.Once
	waitErr  error
}

func (p process) spawn(args []string) (child, error) {
	cmd := exec.Command(p.binary, args...)
	cmd.Dir = p.dir
	cmd.Env = p.env
	cmd.SysProcAttr = &syscall.SysProcAttr{Setpgid: true}
	c := &liveChild{cmd: cmd, stderr: &limitedBuffer{}, lines: make(chan []byte, lineBuffer), exited: make(chan struct{}), killed: make(chan struct{})}
	cmd.Stderr = c.stderr
	stdin, err := cmd.StdinPipe()
	if err != nil {
		return nil, err
	}
	stdout, err := cmd.StdoutPipe()
	if err != nil {
		return nil, err
	}
	if err := cmd.Start(); err != nil {
		return nil, err
	}
	c.stdin = stdin
	go c.read(stdout)
	return c, nil
}

func (c *liveChild) read(stdout io.Reader) {
	defer close(c.exited)
	defer close(c.lines)
	scanner := bufio.NewScanner(stdout)
	scanner.Buffer(make([]byte, 0, 64<<10), maxOutputLineBytes)
	for scanner.Scan() {
		line := bytes.Clone(scanner.Bytes())
		select {
		case c.lines <- line:
		case <-c.killed:
			_, _ = io.Copy(io.Discard, stdout)
			return
		}
	}
	_, _ = io.Copy(io.Discard, stdout)
}

func (c *liveChild) send(ctx context.Context, stdin []byte, onLine func([]byte)) (string, error) {
	stop := context.AfterFunc(ctx, c.kill)
	defer stop()
	_, writeErr := c.stdin.Write(stdin)
	_ = c.stdin.Close()
	for line := range c.lines {
		onLine(line)
	}
	err := c.wait()
	if err == nil {
		err = writeErr
	}
	return c.stderr.String(), err
}

func (c *liveChild) kill() {
	c.killOnce.Do(func() {
		close(c.killed)
		_ = syscall.Kill(-c.cmd.Process.Pid, syscall.SIGKILL)
		_ = c.stdin.Close()
		go func() { _ = c.wait() }()
	})
}

func (c *liveChild) hasExited() bool {
	select {
	case <-c.exited:
		return true
	default:
		return false
	}
}

func (c *liveChild) wait() error {
	c.waitOnce.Do(func() {
		<-c.exited
		c.waitErr = c.cmd.Wait()
	})
	return c.waitErr
}
