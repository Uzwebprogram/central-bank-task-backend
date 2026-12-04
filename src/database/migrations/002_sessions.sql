CREATE TABLE sessions (
  id_hash           BYTEA       PRIMARY KEY,
  user_id           UUID        NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  kc_session_id     TEXT,
  access_token_enc  TEXT        NOT NULL,
  refresh_token_enc TEXT        NOT NULL,
  id_token_enc      TEXT,
  access_expires_at TIMESTAMPTZ NOT NULL,
  csrf_token        TEXT        NOT NULL,
  ip                INET,
  user_agent        TEXT,
  created_at        TIMESTAMPTZ NOT NULL DEFAULT now(),
  last_seen_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  expires_at        TIMESTAMPTZ NOT NULL
);
CREATE INDEX sessions_user_idx ON sessions (user_id);
CREATE INDEX sessions_kc_session_idx ON sessions (kc_session_id);
CREATE INDEX sessions_expires_idx ON sessions (expires_at);

-- migrate:down
DROP TABLE IF EXISTS sessions;
