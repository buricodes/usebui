-- name: CreateJob :one
INSERT INTO jobs (user_id, agent_name, type, input, idempotency_key)
VALUES ($1, $2, $3, $4, $5)
ON CONFLICT (user_id, idempotency_key) WHERE idempotency_key IS NOT NULL DO NOTHING
RETURNING *;

-- name: GetJobByIdempotencyKey :one
SELECT * FROM jobs WHERE user_id = $1 AND idempotency_key = $2;

-- name: GetJobForUser :one
SELECT * FROM jobs WHERE id = $1 AND user_id = $2;

-- name: MarkJobRunning :one
UPDATE jobs SET status = 'running', started_at = now(), attempts = attempts + 1, updated_at = now()
WHERE id = $1
RETURNING *;

-- name: MarkJobSucceeded :one
UPDATE jobs SET status = 'succeeded', result = $2, finished_at = now(), updated_at = now()
WHERE id = $1
RETURNING *;

-- name: MarkJobFailed :one
UPDATE jobs SET status = 'failed', error = $2, finished_at = now(), updated_at = now()
WHERE id = $1
RETURNING *;

-- name: FailInterruptedJobs :execrows
UPDATE jobs SET status = 'failed', error = 'Interrupted by a server restart', finished_at = now(), updated_at = now()
WHERE status IN ('pending', 'running');

-- name: UpdateJobProgress :one
UPDATE jobs SET progress = $2, updated_at = now()
WHERE id = $1
RETURNING *;
