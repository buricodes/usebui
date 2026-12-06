package initialize

import (
	"cmp"
	"os"

	"server-bui/global"
	"server-bui/pkg/analytics"
)

const posthogEUHost = "https://eu.i.posthog.com"

func Analytics() {
	key := os.Getenv("POSTHOG_KEY")
	if key == "" {
		global.Logger.Info("analytics: off (no POSTHOG_KEY)")
		return
	}
	if err := analytics.Init(key, cmp.Or(os.Getenv("POSTHOG_HOST"), posthogEUHost), global.Config.App.Env); err != nil {
		global.Logger.Warn("analytics: posthog not started", "error", err.Error())
		return
	}
	global.Logger.Info("analytics: posthog")
}
