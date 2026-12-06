CREATE TABLE users (
    id BIGSERIAL PRIMARY KEY,
    clerk_id TEXT NOT NULL UNIQUE,
    email TEXT NOT NULL,
    first_name TEXT,
    last_name TEXT,
    image_url TEXT,
    payment_provider_customer_id TEXT UNIQUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE jobs (
    id BIGSERIAL PRIMARY KEY,
    user_id BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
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

CREATE TABLE subscriptions (
    id BIGSERIAL PRIMARY KEY,
    provider TEXT NOT NULL,
    provider_subscription_id TEXT NOT NULL,
    user_id BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    status TEXT NOT NULL,

    product_id TEXT NOT NULL,
    currency TEXT NOT NULL,
    recurring_pre_tax_amount BIGINT NOT NULL,

    subscription_period_interval TEXT NOT NULL,
    subscription_period_count INTEGER,

    next_billing_date TIMESTAMPTZ,
    previous_billing_date TIMESTAMPTZ,
    cancel_at_next_billing_date BOOLEAN NOT NULL DEFAULT FALSE,
    cancelled_at               TIMESTAMPTZ,
    provider_event_at TIMESTAMPTZ,
    
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    UNIQUE(provider, provider_subscription_id)
);

CREATE INDEX subscriptions_user_id_idx ON subscriptions (user_id);

CREATE TABLE webhook_events (
    id BIGSERIAL PRIMARY KEY,
    provider TEXT NOT NULL,
    provider_webhook_id TEXT NOT NULL,
    event_type TEXT NOT NULL,
    received_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    UNIQUE(provider, provider_webhook_id)
);


CREATE TABLE memories (
    id BIGSERIAL PRIMARY KEY,
    user_id BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    kind TEXT NOT NULL
        CHECK (kind IN ('about_me','preference','contact','item','snippet','link','note')),
    personal BOOLEAN NOT NULL DEFAULT FALSE,
    title TEXT NOT NULL,
    content TEXT NOT NULL DEFAULT '',
    data JSONB NOT NULL DEFAULT '{}',
    keywords TEXT NOT NULL DEFAULT '',
    source_url TEXT NOT NULL DEFAULT '',
    source_title TEXT NOT NULL DEFAULT '',
    search TSVECTOR NOT NULL GENERATED ALWAYS AS (
        to_tsvector('simple', title || ' ' || content || ' ' || keywords)
    ) STORED,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    last_used_at TIMESTAMPTZ
);

CREATE INDEX memories_user_kind_idx ON memories (user_id, kind);
CREATE INDEX memories_search_idx ON memories USING GIN (search);

CREATE TABLE usage_events (
    id BIGSERIAL PRIMARY KEY,
    user_id BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    kind TEXT NOT NULL CHECK (kind IN ('question','full_quality','proactive','heavy','speech','listen')),
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX usage_events_user_kind_time_idx ON usage_events (user_id, kind, created_at);

CREATE TABLE agent_jobs (
    id TEXT PRIMARY KEY,
    user_id BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    label TEXT NOT NULL,
    task TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'running'
        CHECK (status IN ('running','waiting','done','failed','cancelled')),
    plan JSONB NOT NULL DEFAULT '[]',
    question JSONB,
    result TEXT NOT NULL DEFAULT '',
    error TEXT NOT NULL DEFAULT '',
    history JSONB NOT NULL DEFAULT '[]',
    steps INTEGER NOT NULL DEFAULT 0,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    depth TEXT NOT NULL DEFAULT 'compare'
        CHECK (depth IN ('quick','compare','deep'))
);
CREATE INDEX agent_jobs_user_idx ON agent_jobs (user_id, created_at DESC);
CREATE INDEX agent_jobs_status_idx ON agent_jobs (status);

CREATE TABLE agent_events (
    job_id TEXT NOT NULL REFERENCES agent_jobs(id) ON DELETE CASCADE,
    seq INTEGER NOT NULL,
    kind TEXT NOT NULL,
    payload JSONB NOT NULL DEFAULT '{}',
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    PRIMARY KEY (job_id, seq)
);
