
-- Authentication credentials
CREATE TABLE auth_credentials (
    id BIGSERIAL PRIMARY KEY,

    account_type VARCHAR(10) NOT NULL
        CHECK (account_type IN ('USER', 'VENDOR')),

    role VARCHAR(10) NOT NULL
        CHECK (role IN ('ADMIN', 'USER', 'VENDOR')),

    user_id BIGINT UNIQUE REFERENCES users(id),
    vendor_id BIGINT UNIQUE REFERENCES vendors(id),

    login_id VARCHAR(100) NOT NULL UNIQUE,
    password_hash TEXT NOT NULL,

    active BOOLEAN NOT NULL DEFAULT TRUE,

    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT chk_auth_account_mapping CHECK (
        (
            account_type = 'USER'
            AND role IN ('ADMIN', 'USER')
            AND user_id IS NOT NULL
            AND vendor_id IS NULL
        )
        OR
        (
            account_type = 'VENDOR'
            AND role = 'VENDOR'
            AND user_id IS NULL
            AND vendor_id IS NOT NULL
        )
    )
);

-- Refresh tokens
CREATE TABLE refresh_tokens (
    id BIGSERIAL PRIMARY KEY,

    credential_id BIGINT NOT NULL
        REFERENCES auth_credentials(id) ON DELETE CASCADE,

    token_hash TEXT NOT NULL UNIQUE,

    expires_at TIMESTAMPTZ NOT NULL,

    revoked_at TIMESTAMPTZ,

    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX idx_refresh_tokens_credential
    ON refresh_tokens(credential_id);
