package claudecli

import (
	"context"
	"testing"
	"time"
)

func TestLiveChildWaitsOnStdinThenStreams(t *testing.T) {
	proc, err := process{binary: "/bin/cat"}.spawn(nil)
	if err != nil {
		t.Fatal(err)
	}
	time.Sleep(50 * time.Millisecond)
	if proc.hasExited() {
		t.Fatal("a spawned child waits for its input")
	}
	var lines []string
	if _, err := proc.send(context.Background(), []byte("one\ntwo\n"), func(line []byte) { lines = append(lines, string(line)) }); err != nil {
		t.Fatal(err)
	}
	if len(lines) != 2 || lines[0] != "one" || lines[1] != "two" || !proc.hasExited() {
		t.Fatalf("lines %v exited %v", lines, proc.hasExited())
	}
}

func TestLiveChildKillAndCancel(t *testing.T) {
	idle, err := process{binary: "/bin/cat"}.spawn(nil)
	if err != nil {
		t.Fatal(err)
	}
	idle.kill()
	deadline := time.Now().Add(2 * time.Second)
	for !idle.hasExited() && time.Now().Before(deadline) {
		time.Sleep(10 * time.Millisecond)
	}
	if !idle.hasExited() {
		t.Fatal("a killed child exits")
	}
	slow, err := process{binary: "/bin/sleep"}.spawn([]string{"5"})
	if err != nil {
		t.Fatal(err)
	}
	ctx, cancel := context.WithTimeout(context.Background(), 100*time.Millisecond)
	defer cancel()
	start := time.Now()
	if _, err := slow.send(ctx, nil, func([]byte) {}); err == nil || time.Since(start) > 2*time.Second {
		t.Fatalf("cancel kills the child: err %v after %v", err, time.Since(start))
	}
}
