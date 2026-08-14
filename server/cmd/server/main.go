package main

import (
	"fmt"

	"server-bui/global"
	"server-bui/internal/initialize"
	"server-bui/pkg/utils"
)

func main() {
	loadedEnv := utils.LoadDotEnv(".env")

	initialize.LoadConfig("config/config.yaml")
	initialize.LoadLogger()

	if loadedEnv {
		global.Logger.Info("loaded .env file")
	}

	aiService := initialize.AIService()
	ttsService := initialize.TTSService()
	sttService := initialize.STTService()

	pool := initialize.Database()
	defer pool.Close()
	userService := initialize.UserService(pool)

	router := initialize.Routers(aiService, ttsService, sttService, userService)

	addr := fmt.Sprintf(":%d", global.Config.Server.Port)
	global.Logger.Info("server-bui starting", "addr", addr)

	if err := router.Run(addr); err != nil {
		global.Logger.Error("server stopped", "error", err)
	}
}
