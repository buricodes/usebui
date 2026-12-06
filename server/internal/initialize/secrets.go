package initialize

import (
	"log"
	"os"

	"server-bui/pkg/svix"
)

func ClerkWebhookSecret() string {
	secret := os.Getenv("CLERK_WEBHOOK_SIGNING_SECRET")
	if err := svix.CheckSecret(secret); err != nil {
		log.Fatalf("CLERK_WEBHOOK_SIGNING_SECRET is missing or invalid: %v", err)
	}
	return secret
}
