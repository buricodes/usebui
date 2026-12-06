-- name: UpsertUser :one
INSERT INTO users (clerk_id, email, first_name, last_name, image_url)
VALUES ($1, $2, $3, $4, $5)
ON CONFLICT (clerk_id) DO UPDATE SET
    email = EXCLUDED.email,
    first_name = EXCLUDED.first_name,
    last_name = EXCLUDED.last_name,
    image_url = EXCLUDED.image_url,
    updated_at = now()
RETURNING *;

-- name: GetUserByClerkID :one
SELECT * FROM users WHERE clerk_id = $1;

-- name: GetOldestUserByEmail :one
SELECT * FROM users WHERE lower(email) = lower($1) ORDER BY id LIMIT 1;

-- name: RelinkUser :one
UPDATE users SET clerk_id = $2, updated_at = now() WHERE id = $1 RETURNING *;

-- name: GetUserClerkID :one
SELECT clerk_id FROM users WHERE id = $1;
