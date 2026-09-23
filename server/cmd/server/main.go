package main

import (
	"fmt"
	"os"

	"github.com/clerk/clerk-sdk-go/v2"

	"server-bui/global"
	"server-bui/internal/controller"
	"server-bui/internal/initialize"
	"server-bui/internal/middlewares"
	"server-bui/internal/repo"
	"server-bui/internal/routers"
	"server-bui/internal/service"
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

	pool := initialize.Database()
	defer pool.Close()
	services := service.NewServiceContainer(
		repo.New(pool),
		initialize.AIProviders(),
		initialize.Acknowledgment(),
		initialize.Annotate(),
		initialize.Jev(),
		initialize.TTSProviders(),
		initialize.STTProviders(),
		pool,
	)
	middlewares := middlewares.NewMiddlewareContainer(services)
	controllers := controller.NewContainer(services)

	router := routers.RegisterRoutes(services, controllers, middlewares)

	addr := fmt.Sprintf(":%d", global.Config.Server.Port)
	global.Logger.Info("server-bui starting", "addr", addr)

	if err := router.Run(addr); err != nil {
		global.Logger.Error("server stopped", "error", err)
	}
}
