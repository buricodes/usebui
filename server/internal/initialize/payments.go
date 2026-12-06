package initialize

import (
	"context"
	"log"
	"os"
	"time"

	"server-bui/global"
	"server-bui/internal/models"
	"server-bui/internal/service/payment_service/dodo"
	"server-bui/pkg/svix"
)

type Payments struct {
	Dodo     dodo.Settings
	Products map[string]models.PlanName
}

var planProducts = map[models.PlanName]string{
	models.PlanNamePlus: "DODO_PAYMENTS_PRODUCT_ID_PLUS",
	models.PlanNamePro:  "DODO_PAYMENTS_PRODUCT_ID_PRO",
}

func LoadPayments() Payments {
	settings := dodo.Settings{
		APIKey:        requiredEnv("DODO_PAYMENTS_API_KEY"),
		WebhookSecret: requiredEnv("DODO_PAYMENTS_WEBHOOK_SECRET"),
		Live:          !global.Config.App.IsDevelopment(),
		ReturnURL:     global.Config.Payments.ReturnURL,
		Products:      map[string]string{},
	}
	if err := svix.CheckSecret(settings.WebhookSecret); err != nil {
		log.Fatalf("DODO_PAYMENTS_WEBHOOK_SECRET is invalid: %v", err)
	}
	products := map[string]models.PlanName{}
	for plan, name := range planProducts {
		id := requiredEnv(name)
		settings.Products[string(plan)] = id
		products[id] = plan
	}
	ctx, cancel := context.WithTimeout(context.Background(), 15*time.Second)
	defer cancel()
	if err := dodo.NewDodoPaymentAdapter(settings).CheckProducts(ctx); err != nil {
		log.Fatalf("Dodo products do not match the API key in live=%v mode: %v", settings.Live, err)
	}
	global.Logger.Info("payments", "provider", "dodo", "live", settings.Live)
	return Payments{Dodo: settings, Products: products}
}

func requiredEnv(name string) string {
	value := os.Getenv(name)
	if value == "" {
		log.Fatalf("%s is missing", name)
	}
	return value
}
