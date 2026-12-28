-- Safe, idempotent, purely additive migration for MindSpace.
-- Adds site_visit_daily table for landing page visitor tracking (UTC daily buckets).
-- Does NOT drop, truncate, or delete any data.

BEGIN;

CREATE TABLE IF NOT EXISTS "site_visit_daily" (
  "day" DATE PRIMARY KEY,
  "count" BIGINT NOT NULL DEFAULT 0,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);

COMMIT;
