package dodo

import (
	"context"
	"encoding/json"
	"fmt"
	"os"
	"strconv"

	"github.com/dodopayments/dodopayments-go"
	"github.com/dodopayments/dodopayments-go/option"
	"github.com/dodopayments/dodopayments-go/shared"

	"server-bui/internal/service/payment_service"
	"server-bui/pkg/svix"
)

const providerName = "dodo"

type DodoPaymentAdapter struct {
	client *dodopayments.Client
}

var _ payment_service.PaymentGatewayProviders = (*DodoPaymentAdapter)(nil)

func NewDodoPaymentAdapter() *DodoPaymentAdapter {
	client := dodopayments.NewClient(option.WithEnvironmentTestMode())
	return &DodoPaymentAdapter{
		client: client,
	}
}

func (d *DodoPaymentAdapter) CreatePayment(ctx context.Context, req *payment_service.CreatePaymentRequest) (*payment_service.CreatePaymentResult, error) {
	productID := findProductID(req.Plan, req.Period)
	if productID == "" {
		return nil, fmt.Errorf("dodo: no product configured for plan %q period %q", req.Plan, req.Period)
	}
	res, err := d.client.CheckoutSessions.New(ctx, dodopayments.CheckoutSessionNewParams{
		CheckoutSessionRequest: dodopayments.CheckoutSessionRequestParam{
			ProductCart: dodopayments.F([]dodopayments.ProductItemReqParam{
				{
					ProductID: dodopayments.F(productID),
					Quantity:  dodopayments.F(int64(1)),
				},
			}),
			Customer: dodopayments.F[dodopayments.CustomerRequestUnionParam](dodopayments.NewCustomerParam{
				Email: dodopayments.F(req.Email),
			}),
			Metadata: dodopayments.F(dodopayments.MetadataParam{
				"user_id": shared.UnionString(strconv.FormatInt(req.UserID, 10)),
			}),
			ReturnURL: dodopayments.F("https://usebui.com/"),
		},
	})
	if err != nil {
		return nil, err
	}
	return &payment_service.CreatePaymentResult{
		SessionID:   res.SessionID,
		CheckoutURL: res.CheckoutURL,
		PaymentID:   res.PaymentID,
	}, nil
}

func findProductID(plan string, period string) string {
	if plan == "plus" {
		if period == "monthly" {
			return os.Getenv("DODO_PAYMENTS_PRODUCT_ID_PLUS_MONTHLY")
		} else if period == "yearly" {
			return os.Getenv("DODO_PAYMENTS_PRODUCT_ID_PLUS_YEARLY")
		}
	}
	if plan == "pro" {
		if period == "monthly" {
			return os.Getenv("DODO_PAYMENTS_PRODUCT_ID_PRO_MONTHLY")
		} else if period == "yearly" {
			return os.Getenv("DODO_PAYMENTS_PRODUCT_ID_PRO_YEARLY")
		}
	}
	return ""
}

func (d *DodoPaymentAdapter) ParseWebhook(body []byte, headers payment_service.WebhookHeaders) (*payment_service.SubscriptionEvent, error) {
	secret := os.Getenv("DODO_PAYMENTS_WEBHOOK_SECRET")
	if err := svix.Verify(body, headers.ID, headers.Timestamp, headers.Signature, secret); err != nil {
		return nil, fmt.Errorf("%w: %v", payment_service.ErrInvalidSignature, err)
	}

	var envelope DodoWebhookEnvelope
	if err := json.Unmarshal(body, &envelope); err != nil {
		return nil, fmt.Errorf("%w: %v", payment_service.ErrInvalidPayload, err)
	}

	switch envelope.Type {
	case "subscription.active", "subscription.renewed", "subscription.updated",
		"subscription.on_hold", "subscription.paused", "subscription.unpaused",
		"subscription.plan_changed", "subscription.cancelled", "subscription.expired",
		"subscription.failed", "subscription.update_payment_method":
	default:
		return nil, nil
	}

	var sub DodoSubscriptionData
	if err := json.Unmarshal(envelope.Data, &sub); err != nil {
		return nil, fmt.Errorf("%w: %v", payment_service.ErrInvalidPayload, err)
	}

	// Set at checkout-session creation; without it the event cannot be synced.
	userID, err := strconv.ParseInt(sub.Metadata["user_id"], 10, 64)
	if err != nil {
		return nil, fmt.Errorf("%w: missing or invalid user_id metadata on subscription %s", payment_service.ErrUnknownUser, sub.SubscriptionID)
	}

	return &payment_service.SubscriptionEvent{
		Provider:        providerName,
		ProviderEventID: headers.ID,
		EventType:       envelope.Type,
		Subscription: payment_service.SubscriptionState{
			ProviderSubscriptionID:  sub.SubscriptionID,
			ProviderCustomerID:      sub.Customer.CustomerID,
			UserID:                  userID,
			Status:                  mapStatus(sub.Status),
			ProductID:               sub.ProductID,
			Currency:                sub.Currency,
			RecurringPreTaxAmount:   sub.RecurringPreTaxAmount,
			PeriodInterval:          sub.SubscriptionPeriodInterval,
			PeriodCount:             int32(sub.SubscriptionPeriodCount),
			NextBillingDate:         sub.NextBillingDate,
			PreviousBillingDate:     sub.PreviousBillingDate,
			CancelAtNextBillingDate: sub.CancelAtNextBillingDate,
			CancelledAt:             sub.CancelledAt,
		},
	}, nil
}

func mapStatus(status string) string {
	switch status {
	case "pending":
		return payment_service.SubscriptionStatusPending
	case "active":
		return payment_service.SubscriptionStatusActive
	case "on_hold":
		return payment_service.SubscriptionStatusOnHold
	case "paused":
		return payment_service.SubscriptionStatusPaused
	case "cancelled":
		return payment_service.SubscriptionStatusCancelled
	case "failed":
		return payment_service.SubscriptionStatusFailed
	case "expired":
		return payment_service.SubscriptionStatusExpired
	default:
		return status
	}
}
