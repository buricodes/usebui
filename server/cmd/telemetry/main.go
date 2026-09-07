package main

import (
	"bufio"
	"fmt"
	"math"
	"os"
	"path/filepath"
	"regexp"
	"sort"
	"strconv"
	"strings"
)

const defaultLogsDir = "logs"

type turnRecord struct {
	turnType      string
	firstSpeechMs *int
}

func findLatestLogFile(dir string) (string, error) {
	entries, err := os.ReadDir(dir)
	if err != nil {
		return "", err
	}

	var latest string
	var latestMod int64
	for _, e := range entries {
		if e.IsDir() || !strings.HasPrefix(e.Name(), "server-bui-") || !strings.HasSuffix(e.Name(), ".log") {
			continue
		}
		info, err := e.Info()
		if err != nil {
			continue
		}
		if mod := info.ModTime().UnixNano(); mod > latestMod {
			latestMod = mod
			latest = e.Name()
		}
	}
	if latest == "" {
		return "", fmt.Errorf("no server-bui-*.log files found in %s", dir)
	}
	return filepath.Join(dir, latest), nil
}

var (
	elapsedMsRe = regexp.MustCompile(`elapsedMs=(\d+)`)
	typeRe      = regexp.MustCompile(`type=(\S+)`)
)

func parseLog(path string) ([]turnRecord, error) {
	f, err := os.Open(path)
	if err != nil {
		return nil, err
	}
	defer f.Close()

	scanner := bufio.NewScanner(f)
	scanner.Buffer(make([]byte, 0, 64*1024), 1024*1024)

	var records []turnRecord
	var pendingSpeechMs *int
	var pendingType string

	for scanner.Scan() {
		line := scanner.Text()
		switch {
		case strings.Contains(line, `msg="first tts done"`):
			if m := elapsedMsRe.FindStringSubmatch(line); m != nil {
				if ms, err := strconv.Atoi(m[1]); err == nil {
					pendingSpeechMs = &ms
				}
			}
		case strings.Contains(line, `msg="turn done (action)"`):
			pendingType = "action"
			if m := typeRe.FindStringSubmatch(line); m != nil {
				pendingType = m[1]
			}
		case strings.Contains(line, `msg="turn done"`):
			pendingType = "reply"
		case strings.Contains(line, `msg=request method=POST path=/api/v1/turn`):
			turnType := pendingType
			if turnType == "" {
				turnType = "unknown"
			}
			records = append(records, turnRecord{turnType: turnType, firstSpeechMs: pendingSpeechMs})
			pendingSpeechMs = nil
			pendingType = ""
		}
	}
	if err := scanner.Err(); err != nil {
		return nil, err
	}
	return records, nil
}

func percentile(sorted []int, p float64) int {
	if len(sorted) == 0 {
		return 0
	}
	idx := int(math.Ceil(p*float64(len(sorted)))) - 1
	if idx < 0 {
		idx = 0
	}
	if idx >= len(sorted) {
		idx = len(sorted) - 1
	}
	return sorted[idx]
}

func summarize(label string, values []int) {
	if len(values) == 0 {
		return
	}
	sort.Ints(values)
	if len(values) < 5 {
		fmt.Printf("  %-16s n=%-3d too few samples for percentiles, raw values (ms): %v\n", label, len(values), values)
		return
	}
	sum := 0
	for _, v := range values {
		sum += v
	}
	mean := sum / len(values)
	fmt.Printf("  %-16s n=%-3d p50=%dms p90=%dms min=%dms max=%dms mean=%dms\n",
		label, len(values), percentile(values, 0.5), percentile(values, 0.9), values[0], values[len(values)-1], mean)
}

func main() {
	path := ""
	if len(os.Args) > 1 {
		path = os.Args[1]
	} else {
		found, err := findLatestLogFile(defaultLogsDir)
		if err != nil {
			fmt.Fprintln(os.Stderr, "telemetry:", err)
			os.Exit(1)
		}
		path = found
	}

	records, err := parseLog(path)
	if err != nil {
		fmt.Fprintln(os.Stderr, "telemetry:", err)
		os.Exit(1)
	}

	var overall []int
	byType := make(map[string][]int)
	excluded := 0
	for _, r := range records {
		if r.firstSpeechMs == nil {
			excluded++
			continue
		}
		overall = append(overall, *r.firstSpeechMs)
		byType[r.turnType] = append(byType[r.turnType], *r.firstSpeechMs)
	}

	fmt.Printf("file: %s\n", path)
	fmt.Printf("turns: %d total, %d excluded (no spoken output)\n\n", len(records), excluded)

	fmt.Println("time-to-first-speech, overall:")
	summarize("all", overall)

	if len(byType) > 0 {
		fmt.Println("\nby turn type:")
		types := make([]string, 0, len(byType))
		for t := range byType {
			types = append(types, t)
		}
		sort.Strings(types)
		for _, t := range types {
			summarize(t, byType[t])
		}
	}
}
