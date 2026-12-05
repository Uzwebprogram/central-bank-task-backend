CREATE TABLE api_logs (
  id          BIGSERIAL   PRIMARY KEY,
  user_id     UUID        REFERENCES users (id) ON DELETE SET NULL,
  method      VARCHAR(8)  NOT NULL,
  path        TEXT        NOT NULL,
  status_code SMALLINT    NOT NULL,
  duration_ms INTEGER     NOT NULL,
  ip          INET,
  user_agent  TEXT,
  request_id  TEXT,
  query       JSONB       NOT NULL DEFAULT '{}'::jsonb,
  body        JSONB,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX api_logs_created_at_idx ON api_logs (created_at DESC);
CREATE INDEX api_logs_user_idx ON api_logs (user_id, created_at DESC);

-- migrate:down
DROP TABLE IF EXISTS api_logs;
