-- name: CreateMemory :one
INSERT INTO memories (user_id, kind, personal, title, content, data, keywords, source_url, source_title)
VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
RETURNING *;

-- name: FindMemoryByTitle :one
SELECT *
FROM memories
WHERE user_id = $1 AND kind = $2 AND lower(title) = lower(sqlc.arg(title)::text)
ORDER BY updated_at DESC
LIMIT 1;

-- name: UpdateMemory :one
UPDATE memories
SET personal = $3, title = $4, content = $5, data = $6, keywords = $7, source_url = $8, source_title = $9, updated_at = now()
WHERE id = $1 AND user_id = $2
RETURNING *;

-- name: ListMemories :many
SELECT *
FROM memories
WHERE user_id = $1
ORDER BY updated_at DESC
LIMIT $2;

-- name: ListMemoriesOfKinds :many
SELECT *
FROM memories
WHERE user_id = $1 AND kind = ANY(sqlc.arg(kinds)::text[])
ORDER BY updated_at DESC
LIMIT $2;

-- name: SearchMemories :many
SELECT *
FROM memories
WHERE user_id = $1
  AND NOT (kind = ANY(sqlc.arg(skip_kinds)::text[]))
  AND search @@ to_tsquery('simple', sqlc.arg(query)::text)
ORDER BY ts_rank(search, to_tsquery('simple', sqlc.arg(query)::text)) DESC, updated_at DESC
LIMIT $2;

-- name: DeleteMemory :execrows
DELETE FROM memories WHERE id = $1 AND user_id = $2;

-- name: TouchMemories :exec
UPDATE memories SET last_used_at = now() WHERE user_id = $1 AND id = ANY(sqlc.arg(ids)::bigint[]);
