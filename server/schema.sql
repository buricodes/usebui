CREATE TABLE users (
    id BIGSERIAL PRIMARY KEY,
    clerk_id TEXT NOT NULL UNIQUE,
    email TEXT NOT NULL,
    first_name TEXT,
    last_name TEXT,
    image_url TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE jobs (
    id BIGSERIAL PRIMARY KEY,
    user_id BIGINT NOT NULL REFERENCES users(id),
    agent_name TEXT NOT NULL CHECK (agent_name IN ('Wren','Fig','Moss','Ash','Sable')),
    type TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'pending'
        CHECK (status IN ('pending','running','succeeded','failed','cancelled')),
    input JSONB NOT NULL,
    result JSONB,
    error TEXT,
    idempotency_key TEXT,
    attempts INT NOT NULL DEFAULT 0,
    cancel_requested_at TIMESTAMPTZ,
    delivered_at TIMESTAMPTZ,
    progress JSONB,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    started_at TIMESTAMPTZ,
    finished_at TIMESTAMPTZ,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX jobs_user_idempotency_key_idx
    ON jobs (user_id, idempotency_key) WHERE idempotency_key IS NOT NULL;
