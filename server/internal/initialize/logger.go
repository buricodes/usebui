package initialize

import (
	"server-bui/global"
	"server-bui/pkg/logger"
)

func LoadLogger() {
	global.Logger = logger.New(global.Config.Logging.Dir)
}
