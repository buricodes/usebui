package global

import (
	"log/slog"

	"server-bui/pkg/setting"
)

var (
	Config *setting.Config
	Logger *slog.Logger
)
