package main

import (
	"context"
	"errors"
	"net/http"
	"os"
	"os/signal"
	"strconv"
	"syscall"
	"time"

	"github.com/clerk/clerk-sdk-go/v2"
	"github.com/gin-gonic/gin"

	"server-bui/global"
	"server-bui/internal/controller"
	"server-bui/internal/initialize"
	"server-bui/internal/middlewares"
	"server-bui/internal/repo"
	"server-bui/internal/routers"
	"server-bui/internal/service"
	"server-bui/pkg/analytics"
	"server-bui/pkg/utils"
)

const (
	readHeaderTimeout = 10 * time.Second
	idleTimeout       = 2 * time.Minute
	shutdownTimeout   = 30 * time.Second
)

func main() {
	loadedEnv := utils.LoadDotEnv(".env")

	initialize.LoadConfig("config/config.yaml")
	initialize.LoadLogger()
	configureRuntime(loadedEnv)
	initialize.Analytics()
	defer analytics.Close()

	clerkWebhookSecret := initialize.ClerkWebhookSecret()
	payments := initialize.LoadPayments()

	pool := initialize.Database()
	defer pool.Close()
	voice := initialize.Voice()
	queries := repo.New(pool)
	services := service.NewServiceContainer(service.Deps{
		Queries:      queries,
		Pool:         pool,
		AI:           initialize.AI(),
		Annotate:     initialize.Annotate(),
		Speaker:      voice,
		Listener:     voice,
		Act:          initialize.Act(voice),
		Agents:       initialize.Agents(queries),
		Dodo:         payments.Dodo,
		PlanProducts: payments.Products,
	})
	defer services.ActService.Close()
	defer services.AgentsService.Close()
	services.AgentsService.Resume(context.Background())

	middlewares := middlewares.NewMiddlewareContainer(services)
	controllers := controller.NewContainer(services, clerkWebhookSecret)

	router := routers.RegisterRoutes(services, controllers, middlewares)

	server := &http.Server{
		Addr:              ":" + listenPort(),
		Handler:           router,
		ReadHeaderTimeout: readHeaderTimeout,
		IdleTimeout:       idleTimeout,
	}

	stop, cancelSignals := signal.NotifyContext(context.Background(), os.Interrupt, syscall.SIGTERM)
	defer cancelSignals()

	serverErr := make(chan error, 1)
	go func() {
		global.Logger.Info("server-bui starting", "addr", server.Addr)
		serverErr <- server.ListenAndServe()
	}()

	select {
	case err := <-serverErr:
		if !errors.Is(err, http.ErrServerClosed) {
			global.Logger.Error("server stopped", "error", err)
		}
		return
	case <-stop.Done():
	}

	global.Logger.Info("shutting down, waiting for open requests", "timeout", shutdownTimeout)
	shutdownCtx, cancelShutdown := context.WithTimeout(context.Background(), shutdownTimeout)
	defer cancelShutdown()
	if err := server.Shutdown(shutdownCtx); err != nil {
		global.Logger.Warn("shutdown did not finish cleanly", "error", err)
		return
	}
	global.Logger.Info("server-bui stopped")
}

func configureRuntime(loadedEnv bool) {
	if global.Config.App.IsDevelopment() {
		gin.SetMode(gin.DebugMode)
	} else {
		gin.SetMode(gin.ReleaseMode)
	}
	if clerkSecretKey := os.Getenv("CLERK_SECRET_KEY"); clerkSecretKey != "" {
		clerk.SetKey(clerkSecretKey)
	} else {
		global.Logger.Warn("CLERK_SECRET_KEY not set, session verification will fail")
	}
	if loadedEnv {
		global.Logger.Info("loaded .env file")
	}
	global.Logger.Info("environment", "appEnv", global.Config.App.Env, "logUserContent", global.Config.Logging.UserContent, "traces", global.Config.Logging.Traces)
}

func listenPort() string {
	if port := os.Getenv("PORT"); port != "" {
		return port
	}
	return strconv.Itoa(global.Config.Server.Port)
}
