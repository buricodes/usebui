package controller

import (
	"encoding/json"
	"errors"
	"net/http"

	"github.com/gin-gonic/gin"

	"server-bui/global"
	"server-bui/internal/models"
	"server-bui/internal/service/payment_service"
	"server-bui/internal/service/user"
	"server-bui/pkg/analytics"
	"server-bui/pkg/response"
	"server-bui/pkg/svix"
)

type WebhookController struct {
	userService        *user.UserService
	paymentService     *payment_service.PaymentService
	clerkSigningSecret string
}

func NewWebhookController(userService *user.UserService, paymentService *payment_service.PaymentService, clerkSigningSecret string) *WebhookController {
	return &WebhookController{userService: userService, paymentService: paymentService, clerkSigningSecret: clerkSigningSecret}
}

func (wc *WebhookController) ClerkWebhook(c *gin.Context) {
	payload, err := c.GetRawData()
	if err != nil {
		response.Fail(c, http.StatusBadRequest, "failed to read request body")
		return
	}

	err = svix.Verify(payload, c.GetHeader("svix-id"), c.GetHeader("svix-timestamp"), c.GetHeader("svix-signature"), wc.clerkSigningSecret)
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

	if event.Type == "user.created" || event.Type == "user.updated" {
		if _, err := wc.userService.UpsertFromClerk(c.Request.Context(), event.Data); err != nil {
			global.Logger.Error("failed to upsert user from clerk webhook", "error", err, "clerkId", event.Data.ID)
			response.Fail(c, http.StatusInternalServerError, "failed to sync user")
			return
		}
	}
	if event.Type == "user.created" {
		analytics.CaptureFor(event.Data.ID, "user_signed_up", nil)
	}

	response.OK(c, nil)
}

func (wc *WebhookController) PaymentProviderWebhook(c *gin.Context) {
	body, err := c.GetRawData()
	if err != nil {
		response.Fail(c, http.StatusBadRequest, "unable to read request body")
		return
	}

	headers := payment_service.WebhookHeaders{
		ID:        c.GetHeader("webhook-id"),
		Signature: c.GetHeader("webhook-signature"),
		Timestamp: c.GetHeader("webhook-timestamp"),
	}

	err = wc.paymentService.HandleWebhook(c.Request.Context(), body, headers)
	switch {
	case err == nil:
		response.OK(c, nil)
	case errors.Is(err, payment_service.ErrInvalidSignature):
		global.Logger.Warn("payment webhook signature verification failed", "error", err)
		response.Fail(c, http.StatusUnauthorized, "invalid signature")
	case errors.Is(err, payment_service.ErrUnknownUser):
		global.Logger.Error("payment webhook for no known user, not retried", "error", err)
		response.OK(c, nil)
	case errors.Is(err, payment_service.ErrInvalidPayload):
		global.Logger.Warn("payment webhook rejected", "error", err)
		response.Fail(c, http.StatusBadRequest, "invalid webhook payload")
	default:
		global.Logger.Error("payment webhook processing failed", "error", err)
		response.Fail(c, http.StatusInternalServerError, "unable to process webhook")
	}
}
