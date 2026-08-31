-- name: ClaimWebhookEvent :execrows
INSERT INTO webhook_events (provider, provider_webhook_id, event_type)
VALUES ($1, $2, $3)
ON CONFLICT (provider, provider_webhook_id) DO NOTHING;

-- name: UpsertSubscription :one
INSERT INTO subscriptions (
    provider,
    provider_subscription_id,
    user_id,
    status,
    product_id,
    currency,
    recurring_pre_tax_amount,
    subscription_period_interval,
    subscription_period_count,
    next_billing_date,
    previous_billing_date,
    cancel_at_next_billing_date,
    cancelled_at
)
VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13)

ON CONFLICT (provider, provider_subscription_id) DO UPDATE SET
    status = EXCLUDED.status,
    product_id = EXCLUDED.product_id,
    currency = EXCLUDED.currency,
    recurring_pre_tax_amount = EXCLUDED.recurring_pre_tax_amount,
    subscription_period_interval = EXCLUDED.subscription_period_interval,
    subscription_period_count = EXCLUDED.subscription_period_count,
    next_billing_date = EXCLUDED.next_billing_date,
    previous_billing_date = EXCLUDED.previous_billing_date,
    cancel_at_next_billing_date = EXCLUDED.cancel_at_next_billing_date,
    cancelled_at = EXCLUDED.cancelled_at,
    updated_at = now()

RETURNING *;

-- name: SetUserPaymentProviderCustomerID :exec
UPDATE users SET payment_provider_customer_id = $2, updated_at = now() WHERE id = $1;
