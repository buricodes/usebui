package logger

import (
	"fmt"
	"io"
	"log/slog"
	"os"
	"path/filepath"
	"time"
)

func New(dir string) *slog.Logger {
	level := slog.LevelInfo
	if os.Getenv("LOG_LEVEL") == "debug" {
		level = slog.LevelDebug
	}

	writer, warning := openLogWriter(dir)
	handler := slog.NewTextHandler(writer, &slog.HandlerOptions{
		Level: level,
	})
	logger := slog.New(handler)
	if warning != "" {
		logger.Warn(warning)
	}
	return logger
}

func openLogWriter(dir string) (io.Writer, string) {
	if dir == "" {
		return os.Stdout, ""
	}

	if err := os.MkdirAll(dir, 0755); err != nil {
		return os.Stdout, fmt.Sprintf("logger: could not create log dir %s, logging to stdout only: %s", dir, err)
	}

	name := fmt.Sprintf("server-bui-%s.log", time.Now().Format("20060102-150405"))
	path := filepath.Join(dir, name)
	file, err := os.OpenFile(path, os.O_CREATE|os.O_WRONLY|os.O_APPEND, 0644)
	if err != nil {
		return os.Stdout, fmt.Sprintf("logger: could not open log file %s, logging to stdout only: %s", path, err)
	}

	return io.MultiWriter(os.Stdout, file), ""
}
