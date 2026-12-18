-- Local development only. No draft is published by this migration.
ALTER TABLE matches ADD COLUMN sandbox_ref UUID;
CREATE UNIQUE INDEX matches_sandbox_ref_key ON matches(sandbox_ref);
CREATE UNIQUE INDEX order_events_order_id_correlation_id_key ON order_events(order_id, correlation_id);

CREATE TABLE sandbox_payments (
  id UUID PRIMARY KEY,
  order_id UUID NOT NULL REFERENCES orders(id) ON UPDATE CASCADE ON DELETE RESTRICT,
  provider VARCHAR(12) NOT NULL,
  status "OrderFinancialStatus" NOT NULL DEFAULT 'PAYMENT_PENDING',
  amount VARCHAR(32),
  currency CHAR(3),
  external_id VARCHAR(64) UNIQUE,
  capture_id VARCHAR(64) UNIQUE,
  created_at TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CHECK (status IN ('PAYMENT_PENDING', 'PAYMENT_FAILED', 'PAID')),
  CHECK ((provider = 'local' AND amount IS NULL AND currency IS NULL AND external_id IS NULL AND capture_id IS NULL)
      OR (provider = 'paypal' AND amount IS NOT NULL AND currency IS NOT NULL
          AND (status <> 'PAID' OR (capture_id IS NOT NULL AND external_id IS NOT NULL))))
);
CREATE INDEX sandbox_payments_order_id_created_at_idx ON sandbox_payments(order_id, created_at);
CREATE UNIQUE INDEX sandbox_payment_one_active ON sandbox_payments(order_id)
  WHERE status IN ('PAYMENT_PENDING', 'PAID');
