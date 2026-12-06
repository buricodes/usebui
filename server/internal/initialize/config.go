package initialize

import (
	"log"
	"os"

	"server-bui/global"
	"server-bui/pkg/setting"
)

func LoadConfig(path string) {
	cfg, err := setting.Load(path)
	if err != nil {
		log.Fatalf("failed to load config: %v", err)
	}

	cfg.App.Env = setting.EnvProduction
	if os.Getenv("APP_ENV") == setting.EnvDevelopment {
		cfg.App.Env = setting.EnvDevelopment
	}
	development := cfg.App.IsDevelopment()
	cfg.Logging.UserContent = development
	cfg.Logging.Traces = development
	cfg.Annotate.SaveFixtures = development && os.Getenv("ANNOTATE_SAVE_FIXTURES") == "true"
	cfg.Panel.SaveFixtures = development && os.Getenv("PANEL_SAVE_FIXTURES") == "true"

	global.Config = cfg
}
