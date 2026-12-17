-- CreateSchema
CREATE SCHEMA IF NOT EXISTS "public";

-- CreateEnum
CREATE TYPE "UserStatus" AS ENUM ('ACTIVE', 'SUSPENDED', 'CLOSED');

-- CreateEnum
CREATE TYPE "CapabilityStatus" AS ENUM ('DRAFT', 'ACTIVE', 'ELIGIBLE', 'RESTRICTED');

-- CreateEnum
CREATE TYPE "TripStatus" AS ENUM ('DRAFT', 'PUBLISHED', 'PAUSED', 'IN_PROGRESS', 'COMPLETED', 'CANCELLED', 'EXPIRED');

-- CreateEnum
CREATE TYPE "FlightStatus" AS ENUM ('PLANNED', 'DELAYED', 'DEPARTED', 'ARRIVED', 'CANCELLED');

-- CreateEnum
CREATE TYPE "RequestStatus" AS ENUM ('DRAFT', 'OPEN', 'COMMITTED', 'FULFILLED', 'WITHDRAWN', 'EXPIRED');

-- CreateEnum
CREATE TYPE "MatchStatus" AS ENUM ('PROPOSED', 'ACCEPTED', 'REJECTED', 'WITHDRAWN', 'EXPIRED', 'STALE');

-- CreateEnum
CREATE TYPE "ReservationStatus" AS ENUM ('HELD', 'COMMITTED', 'RELEASED', 'EXPIRED');

-- CreateEnum
CREATE TYPE "OrderPhysicalStatus" AS ENUM ('MATCHED', 'HANDOVER_PENDING', 'HANDED_OVER', 'IN_TRANSIT', 'DELIVERY_PENDING', 'DELIVERED', 'COMPLETED', 'CANCELLED', 'EXPIRED', 'CLOSED_EXCEPTION');

-- CreateEnum
CREATE TYPE "OrderFinancialStatus" AS ENUM ('NOT_QUOTED', 'PAYMENT_PENDING', 'PAID', 'PAYMENT_FAILED', 'REFUND_PENDING', 'PARTIALLY_REFUNDED', 'REFUNDED');

-- CreateEnum
CREATE TYPE "OrderCaseStatus" AS ENUM ('NONE', 'DISPUTED');

-- CreateEnum
CREATE TYPE "VerificationStatus" AS ENUM ('NOT_STARTED', 'PENDING', 'VERIFIED', 'FAILED', 'EXPIRED', 'REVOKED');

-- CreateEnum
CREATE TYPE "JobStatus" AS ENUM ('PENDING', 'PROCESSING', 'SUCCEEDED', 'FAILED', 'DEAD_LETTER');

-- CreateTable
CREATE TABLE "users" (
    "id" UUID NOT NULL,
    "auth_issuer" TEXT NOT NULL,
    "auth_subject" TEXT NOT NULL,
    "status" "UserStatus" NOT NULL DEFAULT 'ACTIVE',
    "locale" VARCHAR(16) NOT NULL DEFAULT 'en',
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "users_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "profiles" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "display_name" VARCHAR(120) NOT NULL,
    "first_name" VARCHAR(120),
    "last_name" VARCHAR(120),
    "date_of_birth" DATE,
    "country_code" CHAR(2),
    "city_label" VARCHAR(160),
    "address_line" VARCHAR(300),
    "contact_email" VARCHAR(320),
    "phone" VARCHAR(32),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "profiles_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "traveler_profiles" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "status" "CapabilityStatus" NOT NULL DEFAULT 'DRAFT',
    "public_bio" VARCHAR(500),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "traveler_profiles_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "sender_capabilities" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "status" "CapabilityStatus" NOT NULL DEFAULT 'ACTIVE',
    "contact_preference" VARCHAR(32),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "sender_capabilities_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "cities" (
    "id" UUID NOT NULL,
    "code" VARCHAR(32) NOT NULL,
    "country_code" CHAR(2) NOT NULL,
    "name" VARCHAR(120) NOT NULL,
    "time_zone" VARCHAR(80) NOT NULL,

    CONSTRAINT "cities_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "trips" (
    "id" UUID NOT NULL,
    "traveler_id" UUID NOT NULL,
    "origin_city_id" UUID NOT NULL,
    "destination_city_id" UUID NOT NULL,
    "departure_at" TIMESTAMPTZ(6),
    "arrival_at" TIMESTAMPTZ(6),
    "origin_time_zone" VARCHAR(80),
    "destination_time_zone" VARCHAR(80),
    "status" "TripStatus" NOT NULL DEFAULT 'DRAFT',
    "terms_version" INTEGER NOT NULL DEFAULT 1,
    "version" INTEGER NOT NULL DEFAULT 1,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "trips_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "flights" (
    "id" UUID NOT NULL,
    "trip_id" UUID NOT NULL,
    "sequence" INTEGER NOT NULL,
    "airline_code" VARCHAR(8),
    "flight_number" VARCHAR(16),
    "departure_airport" CHAR(3) NOT NULL,
    "arrival_airport" CHAR(3) NOT NULL,
    "scheduled_departure" TIMESTAMPTZ(6) NOT NULL,
    "scheduled_arrival" TIMESTAMPTZ(6) NOT NULL,
    "status" "FlightStatus" NOT NULL DEFAULT 'PLANNED',
    "provenance" VARCHAR(32) NOT NULL DEFAULT 'traveler_input',
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "flights_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "capacities" (
    "id" UUID NOT NULL,
    "trip_id" UUID NOT NULL,
    "total_weight_grams" INTEGER NOT NULL,
    "total_volume_cm3" INTEGER NOT NULL,
    "reserved_weight_grams" INTEGER NOT NULL DEFAULT 0,
    "reserved_volume_cm3" INTEGER NOT NULL DEFAULT 0,
    "max_item_length_mm" INTEGER,
    "max_item_width_mm" INTEGER,
    "max_item_height_mm" INTEGER,
    "closed" BOOLEAN NOT NULL DEFAULT false,
    "version" INTEGER NOT NULL DEFAULT 1,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "capacities_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "requests" (
    "id" UUID NOT NULL,
    "sender_id" UUID NOT NULL,
    "origin_city_id" UUID NOT NULL,
    "destination_city_id" UUID NOT NULL,
    "ready_at" TIMESTAMPTZ(6) NOT NULL,
    "deadline_at" TIMESTAMPTZ(6) NOT NULL,
    "item_description" VARCHAR(500) NOT NULL,
    "item_category_code" VARCHAR(64),
    "item_policy_version" VARCHAR(64),
    "weight_grams" INTEGER NOT NULL,
    "volume_cm3" INTEGER NOT NULL,
    "length_mm" INTEGER,
    "width_mm" INTEGER,
    "height_mm" INTEGER,
    "status" "RequestStatus" NOT NULL DEFAULT 'DRAFT',
    "version" INTEGER NOT NULL DEFAULT 1,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "requests_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "matches" (
    "id" UUID NOT NULL,
    "request_id" UUID NOT NULL,
    "trip_id" UUID NOT NULL,
    "proposer_id" UUID NOT NULL,
    "request_version" INTEGER NOT NULL,
    "trip_version" INTEGER NOT NULL,
    "ranking_version" VARCHAR(64) NOT NULL,
    "status" "MatchStatus" NOT NULL DEFAULT 'PROPOSED',
    "sender_consented_at" TIMESTAMPTZ(6),
    "traveler_consented_at" TIMESTAMPTZ(6),
    "expires_at" TIMESTAMPTZ(6),
    "reason_snapshot" JSONB NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "matches_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "reservations" (
    "id" UUID NOT NULL,
    "capacity_id" UUID NOT NULL,
    "trip_id" UUID NOT NULL,
    "request_id" UUID NOT NULL,
    "match_id" UUID NOT NULL,
    "order_id" UUID,
    "weight_grams" INTEGER NOT NULL,
    "volume_cm3" INTEGER NOT NULL,
    "status" "ReservationStatus" NOT NULL DEFAULT 'HELD',
    "expires_at" TIMESTAMPTZ(6),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "reservations_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "orders" (
    "id" UUID NOT NULL,
    "request_id" UUID NOT NULL,
    "match_id" UUID NOT NULL,
    "trip_id" UUID NOT NULL,
    "sender_id" UUID NOT NULL,
    "traveler_id" UUID NOT NULL,
    "physical_status" "OrderPhysicalStatus" NOT NULL DEFAULT 'MATCHED',
    "financial_status" "OrderFinancialStatus" NOT NULL DEFAULT 'NOT_QUOTED',
    "case_status" "OrderCaseStatus" NOT NULL DEFAULT 'NONE',
    "quote_amount_minor" BIGINT,
    "quote_currency" CHAR(3),
    "agreement_snapshot" JSONB NOT NULL,
    "version" INTEGER NOT NULL DEFAULT 1,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "orders_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "identity_verifications" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "provider" VARCHAR(64) NOT NULL,
    "provider_reference" VARCHAR(255),
    "purpose" VARCHAR(64) NOT NULL,
    "status" "VerificationStatus" NOT NULL DEFAULT 'NOT_STARTED',
    "policy_version" VARCHAR(64),
    "verified_at" TIMESTAMPTZ(6),
    "expires_at" TIMESTAMPTZ(6),
    "outcome_metadata" JSONB,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "identity_verifications_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "order_events" (
    "id" UUID NOT NULL,
    "order_id" UUID NOT NULL,
    "event_type" VARCHAR(100) NOT NULL,
    "actor_type" VARCHAR(32) NOT NULL,
    "actor_id" UUID,
    "correlation_id" UUID,
    "payload" JSONB NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "order_events_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "outbox_jobs" (
    "id" UUID NOT NULL,
    "topic" VARCHAR(100) NOT NULL,
    "aggregate_type" VARCHAR(64) NOT NULL,
    "aggregate_id" UUID NOT NULL,
    "effect_key" VARCHAR(200) NOT NULL,
    "payload" JSONB NOT NULL,
    "status" "JobStatus" NOT NULL DEFAULT 'PENDING',
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "available_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "lease_expires_at" TIMESTAMPTZ(6),
    "last_error_code" VARCHAR(100),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "outbox_jobs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "audit_logs" (
    "id" UUID NOT NULL,
    "actor_type" VARCHAR(32) NOT NULL,
    "actor_id" UUID,
    "action" VARCHAR(100) NOT NULL,
    "target_type" VARCHAR(64) NOT NULL,
    "target_id" UUID NOT NULL,
    "reason" VARCHAR(500),
    "correlation_id" UUID,
    "metadata" JSONB,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "audit_logs_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "users_auth_issuer_auth_subject_key" ON "users"("auth_issuer", "auth_subject");

-- CreateIndex
CREATE UNIQUE INDEX "profiles_user_id_key" ON "profiles"("user_id");

-- CreateIndex
CREATE UNIQUE INDEX "traveler_profiles_user_id_key" ON "traveler_profiles"("user_id");

-- CreateIndex
CREATE UNIQUE INDEX "sender_capabilities_user_id_key" ON "sender_capabilities"("user_id");

-- CreateIndex
CREATE UNIQUE INDEX "cities_code_key" ON "cities"("code");

-- CreateIndex
CREATE INDEX "cities_country_code_name_idx" ON "cities"("country_code", "name");

-- CreateIndex
CREATE INDEX "trips_route_departure_status_idx" ON "trips"("origin_city_id", "destination_city_id", "departure_at", "status");

-- CreateIndex
CREATE INDEX "trips_traveler_status_idx" ON "trips"("traveler_id", "status");

-- CreateIndex
CREATE UNIQUE INDEX "flights_trip_id_sequence_key" ON "flights"("trip_id", "sequence");

-- CreateIndex
CREATE UNIQUE INDEX "capacities_trip_id_key" ON "capacities"("trip_id");

-- CreateIndex
CREATE INDEX "requests_route_deadline_status_idx" ON "requests"("origin_city_id", "destination_city_id", "deadline_at", "status");

-- CreateIndex
CREATE INDEX "requests_sender_status_idx" ON "requests"("sender_id", "status");

-- CreateIndex
CREATE INDEX "matches_request_status_idx" ON "matches"("request_id", "status");

-- CreateIndex
CREATE INDEX "matches_trip_status_idx" ON "matches"("trip_id", "status");

-- CreateIndex
CREATE UNIQUE INDEX "matches_request_id_trip_id_key" ON "matches"("request_id", "trip_id");

-- CreateIndex
CREATE UNIQUE INDEX "reservations_match_id_key" ON "reservations"("match_id");

-- CreateIndex
CREATE UNIQUE INDEX "reservations_order_id_key" ON "reservations"("order_id");

-- CreateIndex
CREATE INDEX "reservations_trip_status_expiry_idx" ON "reservations"("trip_id", "status", "expires_at");

-- CreateIndex
CREATE UNIQUE INDEX "orders_request_id_key" ON "orders"("request_id");

-- CreateIndex
CREATE UNIQUE INDEX "orders_match_id_key" ON "orders"("match_id");

-- CreateIndex
CREATE INDEX "orders_trip_status_created_idx" ON "orders"("trip_id", "physical_status", "created_at");

-- CreateIndex
CREATE INDEX "orders_sender_created_idx" ON "orders"("sender_id", "created_at");

-- CreateIndex
CREATE INDEX "orders_traveler_created_idx" ON "orders"("traveler_id", "created_at");

-- CreateIndex
CREATE INDEX "identity_verifications_user_status_created_idx" ON "identity_verifications"("user_id", "status", "created_at");

-- CreateIndex
CREATE INDEX "order_events_order_created_idx" ON "order_events"("order_id", "created_at");

-- CreateIndex
CREATE UNIQUE INDEX "outbox_jobs_effect_key_key" ON "outbox_jobs"("effect_key");

-- CreateIndex
CREATE INDEX "outbox_jobs_claim_idx" ON "outbox_jobs"("status", "available_at");

-- CreateIndex
CREATE INDEX "audit_logs_target_created_idx" ON "audit_logs"("target_type", "target_id", "created_at");

-- CreateIndex
CREATE INDEX "audit_logs_created_idx" ON "audit_logs"("created_at");

-- AddForeignKey
ALTER TABLE "profiles" ADD CONSTRAINT "profiles_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "traveler_profiles" ADD CONSTRAINT "traveler_profiles_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "sender_capabilities" ADD CONSTRAINT "sender_capabilities_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "trips" ADD CONSTRAINT "trips_traveler_id_fkey" FOREIGN KEY ("traveler_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "trips" ADD CONSTRAINT "trips_origin_city_id_fkey" FOREIGN KEY ("origin_city_id") REFERENCES "cities"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "trips" ADD CONSTRAINT "trips_destination_city_id_fkey" FOREIGN KEY ("destination_city_id") REFERENCES "cities"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "flights" ADD CONSTRAINT "flights_trip_id_fkey" FOREIGN KEY ("trip_id") REFERENCES "trips"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "capacities" ADD CONSTRAINT "capacities_trip_id_fkey" FOREIGN KEY ("trip_id") REFERENCES "trips"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "requests" ADD CONSTRAINT "requests_sender_id_fkey" FOREIGN KEY ("sender_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "requests" ADD CONSTRAINT "requests_origin_city_id_fkey" FOREIGN KEY ("origin_city_id") REFERENCES "cities"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "requests" ADD CONSTRAINT "requests_destination_city_id_fkey" FOREIGN KEY ("destination_city_id") REFERENCES "cities"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "matches" ADD CONSTRAINT "matches_request_id_fkey" FOREIGN KEY ("request_id") REFERENCES "requests"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "matches" ADD CONSTRAINT "matches_trip_id_fkey" FOREIGN KEY ("trip_id") REFERENCES "trips"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "matches" ADD CONSTRAINT "matches_proposer_id_fkey" FOREIGN KEY ("proposer_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "reservations" ADD CONSTRAINT "reservations_capacity_id_fkey" FOREIGN KEY ("capacity_id") REFERENCES "capacities"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "reservations" ADD CONSTRAINT "reservations_trip_id_fkey" FOREIGN KEY ("trip_id") REFERENCES "trips"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "reservations" ADD CONSTRAINT "reservations_request_id_fkey" FOREIGN KEY ("request_id") REFERENCES "requests"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "reservations" ADD CONSTRAINT "reservations_match_id_fkey" FOREIGN KEY ("match_id") REFERENCES "matches"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "reservations" ADD CONSTRAINT "reservations_order_id_fkey" FOREIGN KEY ("order_id") REFERENCES "orders"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "orders" ADD CONSTRAINT "orders_request_id_fkey" FOREIGN KEY ("request_id") REFERENCES "requests"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "orders" ADD CONSTRAINT "orders_match_id_fkey" FOREIGN KEY ("match_id") REFERENCES "matches"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "orders" ADD CONSTRAINT "orders_trip_id_fkey" FOREIGN KEY ("trip_id") REFERENCES "trips"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "orders" ADD CONSTRAINT "orders_sender_id_fkey" FOREIGN KEY ("sender_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "orders" ADD CONSTRAINT "orders_traveler_id_fkey" FOREIGN KEY ("traveler_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "identity_verifications" ADD CONSTRAINT "identity_verifications_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "order_events" ADD CONSTRAINT "order_events_order_id_fkey" FOREIGN KEY ("order_id") REFERENCES "orders"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Domain checks not expressible in Prisma's schema language.
ALTER TABLE "users" ADD CONSTRAINT "users_auth_reference_nonempty_check"
  CHECK (btrim("auth_issuer") <> '' AND btrim("auth_subject") <> '');
ALTER TABLE "cities" ADD CONSTRAINT "cities_country_code_check"
  CHECK ("country_code" ~ '^[A-Z]{2}$');
ALTER TABLE "trips" ADD CONSTRAINT "trips_distinct_route_check"
  CHECK ("origin_city_id" <> "destination_city_id");
ALTER TABLE "trips" ADD CONSTRAINT "trips_version_check"
  CHECK ("terms_version" > 0 AND "version" > 0);
ALTER TABLE "trips" ADD CONSTRAINT "trips_published_schedule_check"
  CHECK (
    "status" NOT IN ('PUBLISHED', 'IN_PROGRESS', 'COMPLETED') OR
    ("departure_at" IS NOT NULL AND "arrival_at" IS NOT NULL AND
     "origin_time_zone" IS NOT NULL AND "destination_time_zone" IS NOT NULL AND
     "departure_at" < "arrival_at")
  );
ALTER TABLE "flights" ADD CONSTRAINT "flights_schedule_check"
  CHECK ("sequence" > 0 AND "scheduled_departure" < "scheduled_arrival" AND "departure_airport" <> "arrival_airport");
ALTER TABLE "capacities" ADD CONSTRAINT "capacities_units_check"
  CHECK (
    "total_weight_grams" > 0 AND "total_volume_cm3" > 0 AND
    "reserved_weight_grams" >= 0 AND "reserved_volume_cm3" >= 0 AND
    "reserved_weight_grams" <= "total_weight_grams" AND
    "reserved_volume_cm3" <= "total_volume_cm3" AND "version" > 0 AND
    ("max_item_length_mm" IS NULL OR "max_item_length_mm" > 0) AND
    ("max_item_width_mm" IS NULL OR "max_item_width_mm" > 0) AND
    ("max_item_height_mm" IS NULL OR "max_item_height_mm" > 0)
  );
ALTER TABLE "requests" ADD CONSTRAINT "requests_route_schedule_units_check"
  CHECK (
    "origin_city_id" <> "destination_city_id" AND "ready_at" < "deadline_at" AND
    "weight_grams" > 0 AND "volume_cm3" > 0 AND "version" > 0 AND
    ("length_mm" IS NULL OR "length_mm" > 0) AND
    ("width_mm" IS NULL OR "width_mm" > 0) AND
    ("height_mm" IS NULL OR "height_mm" > 0)
  );
ALTER TABLE "matches" ADD CONSTRAINT "matches_versions_check"
  CHECK ("request_version" > 0 AND "trip_version" > 0);
ALTER TABLE "reservations" ADD CONSTRAINT "reservations_units_check"
  CHECK ("weight_grams" > 0 AND "volume_cm3" > 0);
ALTER TABLE "orders" ADD CONSTRAINT "orders_participants_money_version_check"
  CHECK (
    "sender_id" <> "traveler_id" AND "version" > 0 AND
    (("quote_amount_minor" IS NULL AND "quote_currency" IS NULL) OR
     ("quote_amount_minor" >= 0 AND "quote_currency" ~ '^[A-Z]{3}$'))
  );
ALTER TABLE "identity_verifications" ADD CONSTRAINT "identity_verifications_evidence_check"
  CHECK ("status" <> 'VERIFIED' OR ("provider_reference" IS NOT NULL AND "verified_at" IS NOT NULL));
ALTER TABLE "outbox_jobs" ADD CONSTRAINT "outbox_jobs_attempts_check"
  CHECK ("attempts" >= 0);

-- A request can hold or commit capacity only once at a time. Historical released
-- and expired reservations remain available for audit.
CREATE UNIQUE INDEX "reservations_one_active_per_request_idx"
  ON "reservations" ("request_id")
  WHERE "status" IN ('HELD', 'COMMITTED');
