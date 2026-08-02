package initialize

import (
	"log"

	"server-bui/global"
	"server-bui/pkg/setting"
)

func LoadConfig(path string) {
	cfg, err := setting.Load(path)
	if err != nil {
		log.Fatalf("failed to load config: %v", err)
	}

	global.Config = cfg
}
