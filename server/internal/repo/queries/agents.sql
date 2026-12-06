-- name: CreateAgentJob :one
INSERT INTO agent_jobs (id, user_id, label, task, history, depth)
VALUES ($1, $2, $3, $4, $5, $6)
RETURNING *;

-- name: GetAgentJob :one
SELECT *
FROM agent_jobs
WHERE id = $1 AND user_id = $2;

-- name: ListAgentJobs :many
SELECT id, label, task, depth, status, plan, question, result, error, created_at, updated_at
FROM agent_jobs
WHERE user_id = $1
ORDER BY created_at DESC
LIMIT $2;

-- name: ListUnfinishedAgentJobs :many
SELECT *
FROM agent_jobs
WHERE status IN ('running', 'waiting')
ORDER BY created_at;

-- name: SaveAgentJob :exec
UPDATE agent_jobs
SET status = $2, plan = $3, question = $4, result = $5, error = $6, history = $7, steps = $8, updated_at = now()
WHERE id = $1;

-- name: AppendAgentEvent :one
INSERT INTO agent_events (job_id, seq, kind, payload)
SELECT sqlc.arg(job_id), COALESCE(MAX(seq), 0) + 1, sqlc.arg(kind), sqlc.arg(payload)
FROM agent_events
WHERE job_id = sqlc.arg(job_id)
RETURNING seq;

-- name: ListAgentEvents :many
SELECT seq, kind, payload
FROM agent_events
WHERE job_id = $1 AND seq > $2
ORDER BY seq;
