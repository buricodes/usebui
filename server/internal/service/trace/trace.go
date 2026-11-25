package trace

import (
	"fmt"
	"os"
	"path/filepath"
	"regexp"
	"strings"
	"sync"
	"time"

	"server-bui/global"
)

const dirName = "jev-traces"

var unsafeTraceName = regexp.MustCompile(`[^A-Za-z0-9_-]`)

type Service struct {
	mu  sync.Mutex
	dir string
}

func NewService(enabled bool, logDir string) *Service {
	if !enabled {
		return nil
	}
	return &Service{dir: filepath.Join(logDir, dirName)}
}

func (s *Service) Event(taskID, event, text string) {
	if s == nil || taskID == "" {
		return
	}
	s.write(taskID, fmt.Sprintf("\n----- %s · %s -----\n%s\n", strings.ToUpper(event), time.Now().Format("15:04:05.000"), strings.TrimSpace(text)))
}

func (s *Service) path(taskID string) string {
	name := unsafeTraceName.ReplaceAllString(taskID, "")
	if name == "" {
		name = "no-task"
	}
	return filepath.Join(s.dir, time.Now().Format("20060102")+"-"+name+".log")
}

func (s *Service) write(taskID, text string) {
	s.mu.Lock()
	defer s.mu.Unlock()
	if err := os.MkdirAll(s.dir, 0o755); err != nil {
		global.Logger.Warn("trace dir failed", "error", err.Error())
		return
	}
	path := s.path(taskID)
	file, err := os.OpenFile(path, os.O_CREATE|os.O_APPEND|os.O_WRONLY, 0o644)
	if err != nil {
		global.Logger.Warn("trace write failed", "error", err.Error())
		return
	}
	defer file.Close()
	_, _ = file.WriteString(text)

	latest := filepath.Join(s.dir, "latest.log")
	_ = os.Remove(latest)
	_ = os.Symlink(filepath.Base(path), latest)
}
