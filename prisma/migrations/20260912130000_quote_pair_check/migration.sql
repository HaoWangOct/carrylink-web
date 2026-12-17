-- Correct SQL NULL/UNKNOWN handling without changing unquoted-price semantics.
ALTER TABLE "orders" DROP CONSTRAINT "orders_participants_money_version_check";
ALTER TABLE "orders" ADD CONSTRAINT "orders_participants_money_version_check"
  CHECK (
    "sender_id" <> "traveler_id" AND "version" > 0 AND
    (("quote_amount_minor" IS NULL AND "quote_currency" IS NULL) OR
     ("quote_amount_minor" IS NOT NULL AND "quote_currency" IS NOT NULL AND
      "quote_amount_minor" >= 0 AND "quote_currency" ~ '^[A-Z]{3}$'))
  );
