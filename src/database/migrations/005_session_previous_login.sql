ALTER TABLE sessions ADD COLUMN previous_login_at TIMESTAMPTZ;

-- migrate:down
ALTER TABLE sessions DROP COLUMN IF EXISTS previous_login_at;
