CREATE TABLE audit_logs (
  id         BIGSERIAL   PRIMARY KEY,
  actor_id   UUID        REFERENCES users (id) ON DELETE SET NULL,
  action     VARCHAR(64) NOT NULL,
  entity     VARCHAR(32) NOT NULL,
  entity_id  TEXT,
  payload    JSONB       NOT NULL DEFAULT '{}'::jsonb,
  ip         INET,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX audit_logs_entity_idx ON audit_logs (entity, entity_id);
CREATE INDEX audit_logs_created_at_idx ON audit_logs (created_at DESC);

-- migrate:down
DROP TABLE IF EXISTS audit_logs;
