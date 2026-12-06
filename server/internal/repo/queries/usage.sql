-- name: AddUsage :exec
INSERT INTO usage_events (user_id, kind) VALUES ($1, $2);

-- name: CountUsageSince :one
SELECT count(*) FROM usage_events WHERE user_id = $1 AND kind = $2 AND created_at >= $3;

-- name: LastUsageAt :one
SELECT COALESCE(max(created_at), 'epoch'::timestamptz)::timestamptz FROM usage_events WHERE user_id = $1 AND kind = $2;
