package middlewares

import (
	"context"
	"log"
	"os"
	"strings"

	"server-bui/global"
	"server-bui/internal/service"
	"server-bui/internal/service/plan"

	"github.com/gin-gonic/gin"
)

type Container struct {
	ClerkAuth      gin.HandlerFunc
	ClerkAuthFresh gin.HandlerFunc
	RequestLogger  gin.HandlerFunc
	CORS           gin.HandlerFunc
	BodyLimit      gin.HandlerFunc
	FullQuality    gin.HandlerFunc
	PaidQuality    gin.HandlerFunc
	Heavy          gin.HandlerFunc
	Speech         gin.HandlerFunc
	PlanAllowed    gin.HandlerFunc
	AgentStep      gin.HandlerFunc
	Listen         gin.HandlerFunc
}

func NewMiddlewareContainer(services *service.Container) *Container {
	keys := newJWKCache()
	parties := authorizedParties()
	sync := services.UserService.SyncFromClerk
	lite := services.AIService.Fast.Model()
	return &Container{
		ClerkAuth:      ClerkAuth(services.UserService.GetByClerkIDCached, sync, keys, parties),
		ClerkAuthFresh: ClerkAuth(services.UserService.GetByClerkID, sync, keys, parties),
		RequestLogger:  RequestLogger(),
		CORS:           CORS(),
		BodyLimit:      BodyLimit(),
		FullQuality:    PlanModel(services.PlanService.FullQuality, lite),
		PaidQuality:    PlanModel(services.PlanService.Paid, lite),
		Heavy:          PlanGate(spend(services.PlanService, plan.UsageHeavy)),
		Speech:         PlanGate(spend(services.PlanService, plan.UsageSpeech)),
		PlanAllowed:    PlanGate(services.PlanService.Allowed),
		AgentStep:      PlanGate(services.PlanService.AgentStep),
		Listen:         PlanGate(spend(services.PlanService, plan.UsageListen)),
	}
}

func spend(plans *plan.Service, kind string) func(ctx context.Context, userID int64) error {
	return func(ctx context.Context, userID int64) error {
		return plans.Spend(ctx, userID, kind)
	}
}

func authorizedParties() map[string]bool {
	parties := map[string]bool{}
	for _, party := range strings.Split(os.Getenv("CLERK_AUTHORIZED_PARTIES"), ",") {
		if party = strings.TrimSpace(party); party != "" {
			parties[party] = true
		}
	}
	if len(parties) == 0 && !global.Config.App.IsDevelopment() {
		log.Fatal("CLERK_AUTHORIZED_PARTIES must list the allowed origins in production")
	}
	if len(parties) == 0 {
		global.Logger.Warn("CLERK_AUTHORIZED_PARTIES is empty, session tokens are not checked for their origin")
	}
	return parties
}
