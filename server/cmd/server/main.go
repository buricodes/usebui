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
	global.Logger.Info("environment", "appEnv", global.Config.App.Env, "logUserContent", global.Config.Logging.UserContent, "jevTrace", global.Config.Jev.Trace)

	clerkWebhookSecret := initialize.ClerkWebhookSecret()
	payments := initialize.LoadPayments()

	pool := initialize.Database()
	defer pool.Close()
	services := service.NewServiceContainer(service.Deps{
		Queries:      repo.New(pool),
		Pool:         pool,
		AI:           initialize.AI(),
		Ack:          initialize.Acknowledgment(),
		Annotate:     initialize.Annotate(),
		Jev:          initialize.Jev(),
		ElevenLabs:   initialize.ElevenLabs(),
		Dodo:         payments.Dodo,
		PlanProducts: payments.Products,
	})
	failInterruptedJobs(services)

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

func failInterruptedJobs(services *service.Container) {
	ctx, cancel := context.WithTimeout(context.Background(), 15*time.Second)
	defer cancel()
	count, err := services.JobService.FailInterrupted(ctx)
	if err != nil {
		global.Logger.Warn("could not fail jobs interrupted by the last restart", "error", err)
		return
	}
	if count > 0 {
		global.Logger.Info("failed jobs interrupted by the last restart", "count", count)
	}
}

func listenPort() string {
	if port := os.Getenv("PORT"); port != "" {
		return port
	}
	return strconv.Itoa(global.Config.Server.Port)
}
