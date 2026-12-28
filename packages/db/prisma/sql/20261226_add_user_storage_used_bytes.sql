-- Safe, idempotent, purely additive migration for MindSpace.
-- Adds User.storageUsedBytes (BigInt, default 0) and backfills from existing objects.
-- Does NOT drop, truncate, or delete any data.

BEGIN;

ALTER TABLE "users"
  ADD COLUMN IF NOT EXISTS "storageUsedBytes" BIGINT NOT NULL DEFAULT 0;

-- Backfill exact current byte usage per user from the objects table
UPDATE "users" u
SET "storageUsedBytes" = COALESCE(agg.total_bytes, 0)
FROM (
  SELECT "userId", SUM("sizeBytes")::BIGINT AS total_bytes
  FROM "objects"
  GROUP BY "userId"
) agg
WHERE u.id = agg."userId"
  AND u."storageUsedBytes" IS DISTINCT FROM COALESCE(agg.total_bytes, 0);

-- Ensure users with zero objects remain at 0 (no-op for new default column)
UPDATE "users" u
SET "storageUsedBytes" = 0
WHERE u."storageUsedBytes" <> 0
  AND NOT EXISTS (
    SELECT 1 FROM "objects" o WHERE o."userId" = u.id
  );

COMMIT;
