-- name: ClaimWebhookEvent :execrows
INSERT INTO webhook_events (provider, provider_webhook_id, event_type)
VALUES ($1, $2, $3)
ON CONFLICT (provider, provider_webhook_id) DO NOTHING;

-- name: UpsertSubscription :exec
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
    cancelled_at,
    provider_event_at
)
VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14)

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
    provider_event_at = EXCLUDED.provider_event_at,
    updated_at = now()
WHERE subscriptions.provider_event_at IS NULL
   OR subscriptions.provider_event_at <= EXCLUDED.provider_event_at;

-- name: SetUserPaymentProviderCustomerID :exec
UPDATE users SET payment_provider_customer_id = $2, updated_at = now()
WHERE users.id = $1
  AND NOT EXISTS (SELECT 1 FROM users other WHERE other.payment_provider_customer_id = $2 AND other.id <> $1);

-- name: ActiveSubscriptions :many
SELECT product_id, previous_billing_date, next_billing_date, created_at
FROM subscriptions
WHERE user_id = $1 AND status = 'active'
  AND (next_billing_date IS NULL OR next_billing_date > now() - interval '3 days')
ORDER BY created_at DESC;
