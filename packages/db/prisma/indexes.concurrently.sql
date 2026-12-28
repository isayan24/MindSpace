-- Reference production index rollout (run outside a transaction block for zero-downtime locks).
-- Matches @@index definitions in packages/db/prisma/schema.prisma.

CREATE INDEX CONCURRENTLY IF NOT EXISTS "users_banned_banExpires_idx" ON "users" ("banned", "banExpires");
CREATE INDEX CONCURRENTLY IF NOT EXISTS "sessions_revokedAt_expiresAt_idx" ON "sessions" ("revokedAt", "expiresAt");
CREATE INDEX CONCURRENTLY IF NOT EXISTS "sessions_updatedAt_idx" ON "sessions" ("updatedAt");
CREATE INDEX CONCURRENTLY IF NOT EXISTS "workspaces_userId_updatedAt_idx" ON "workspaces" ("userId", "updatedAt");
CREATE INDEX CONCURRENTLY IF NOT EXISTS "nodes_userId_updatedAt_idx" ON "nodes" ("userId", "updatedAt");
CREATE INDEX CONCURRENTLY IF NOT EXISTS "resources_userId_updatedAt_idx" ON "resources" ("userId", "updatedAt");
CREATE INDEX CONCURRENTLY IF NOT EXISTS "resources_objectId_idx" ON "resources" ("objectId");
CREATE INDEX CONCURRENTLY IF NOT EXISTS "resources_createdAt_idx" ON "resources" ("createdAt");
CREATE INDEX CONCURRENTLY IF NOT EXISTS "objects_createdAt_idx" ON "objects" ("createdAt");
CREATE INDEX CONCURRENTLY IF NOT EXISTS "annotations_userId_updatedAt_idx" ON "annotations" ("userId", "updatedAt");
CREATE INDEX CONCURRENTLY IF NOT EXISTS "annotations_userId_deletedAt_idx" ON "annotations" ("userId", "deletedAt");
CREATE INDEX CONCURRENTLY IF NOT EXISTS "scratchpads_userId_updatedAt_idx" ON "scratchpads" ("userId", "updatedAt");

-- Deduplicate any existing duplicate SyncTombstone rows (keeping the latest deletedAt)
-- BEFORE creating the unique index matching @@unique([userId, entityType, entityId]).
DELETE FROM "sync_tombstones" a
USING "sync_tombstones" b
WHERE a."userId" = b."userId"
  AND a."entityType" = b."entityType"
  AND a."entityId" = b."entityId"
  AND (
    a."deletedAt" < b."deletedAt"
    OR (a."deletedAt" = b."deletedAt" AND a."id" < b."id")
  );

CREATE UNIQUE INDEX CONCURRENTLY IF NOT EXISTS "sync_tombstones_userId_entityType_entityId_key"
  ON "sync_tombstones" ("userId", "entityType", "entityId");
