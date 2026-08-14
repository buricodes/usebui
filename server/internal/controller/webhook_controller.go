package controller

import (
	"encoding/json"
	"net/http"
	"os"

	"github.com/gin-gonic/gin"

	"server-bui/global"
	"server-bui/internal/models"
	"server-bui/internal/service/user"
	"server-bui/pkg/response"
	"server-bui/pkg/svix"
)

type WebhookController struct {
	userService *user.Service
}

func NewWebhookController(userService *user.Service) *WebhookController {
	return &WebhookController{userService: userService}
}

func (wc *WebhookController) ClerkWebhook(c *gin.Context) {
	payload, err := c.GetRawData()
	if err != nil {
		response.Fail(c, http.StatusBadRequest, "failed to read request body")
		return
	}

	secret := os.Getenv("CLERK_WEBHOOK_SIGNING_SECRET")
	err = svix.Verify(payload, c.GetHeader("svix-id"), c.GetHeader("svix-timestamp"), c.GetHeader("svix-signature"), secret)
	if err != nil {
		global.Logger.Warn("clerk webhook signature verification failed", "error", err)
		response.Fail(c, http.StatusUnauthorized, "invalid signature")
		return
	}

	var event models.ClerkWebhookEvent
	if err := json.Unmarshal(payload, &event); err != nil {
		response.Fail(c, http.StatusBadRequest, "invalid webhook payload")
		return
	}

	if event.Type == "user.created" {
		if _, err := wc.userService.UpsertFromClerk(c.Request.Context(), event.Data); err != nil {
			global.Logger.Error("failed to upsert user from clerk webhook", "error", err, "clerkId", event.Data.ID)
			response.Fail(c, http.StatusInternalServerError, "failed to sync user")
			return
		}
	}

	response.OK(c, nil)
}
