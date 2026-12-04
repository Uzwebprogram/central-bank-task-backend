CREATE TABLE payments (
  id         UUID          PRIMARY KEY DEFAULT gen_random_uuid(),
  reference  VARCHAR(32)   NOT NULL UNIQUE,
  payer_name VARCHAR(120)  NOT NULL,
  amount     NUMERIC(18,2) NOT NULL CHECK (amount > 0),
  currency   CHAR(3)       NOT NULL DEFAULT 'UZS',
  method     VARCHAR(16)   NOT NULL CHECK (method IN ('CARD', 'TRANSFER', 'CASH')),
  status     VARCHAR(16)   NOT NULL CHECK (status IN ('SUCCESS', 'PENDING', 'CANCELLED')),
  created_at TIMESTAMPTZ   NOT NULL DEFAULT now()
);
CREATE INDEX payments_created_at_idx ON payments (created_at DESC);
CREATE INDEX payments_status_idx ON payments (status);

CREATE TABLE reports (
  id          UUID          PRIMARY KEY DEFAULT gen_random_uuid(),
  title       VARCHAR(160)  NOT NULL,
  type        VARCHAR(16)   NOT NULL CHECK (type IN ('MONTHLY', 'QUARTERLY', 'YEARLY')),
  period_from DATE          NOT NULL,
  period_to   DATE          NOT NULL,
  total       NUMERIC(18,2) NOT NULL,
  unit        VARCHAR(8)    NOT NULL CHECK (unit IN ('UZS', 'COUNT')),
  created_at  TIMESTAMPTZ   NOT NULL DEFAULT now(),
  CHECK (period_to >= period_from)
);
CREATE INDEX reports_period_idx ON reports (period_from DESC);

-- migrate:down
DROP TABLE IF EXISTS reports;
DROP TABLE IF EXISTS payments;
