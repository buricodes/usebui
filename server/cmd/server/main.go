package main

import (
	"fmt"
	"os"

	"github.com/clerk/clerk-sdk-go/v2"

	"server-bui/global"
	"server-bui/internal/initialize"
	"server-bui/pkg/utils"
)

func main() {
	loadedEnv := utils.LoadDotEnv(".env")

	initialize.LoadConfig("config/config.yaml")
	initialize.LoadLogger()

	if clerkSecretKey := os.Getenv("CLERK_SECRET_KEY"); clerkSecretKey != "" {
		clerk.SetKey(clerkSecretKey)
	} else {
		global.Logger.Warn("CLERK_SECRET_KEY not set, session verification will fail")
	}

	if loadedEnv {
		global.Logger.Info("loaded .env file")
	}

	aiService := initialize.AIService()
	ttsService := initialize.TTSService()
	sttService := initialize.STTService()

	pool := initialize.Database()
	defer pool.Close()
	userService := initialize.UserService(pool)
	jobService := initialize.JobService(pool, aiService)

	router := initialize.Routers(aiService, ttsService, sttService, userService, jobService)

	addr := fmt.Sprintf(":%d", global.Config.Server.Port)
	global.Logger.Info("server-bui starting", "addr", addr)

	if err := router.Run(addr); err != nil {
		global.Logger.Error("server stopped", "error", err)
	}
}
