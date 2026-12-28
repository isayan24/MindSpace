import crypto from 'node:crypto';
import { Prisma } from '@prisma/client';

export interface SyncTombstoneEntry {
  entityType: 'workspace' | 'node' | 'resource' | 'annotation' | 'scratchpad';
  entityId: string;
  deletedAt?: Date;
}

/**
 * Idempotently records sync tombstones inside a transaction, advancing `deletedAt`
 * if an entity ID was previously deleted and later recreated via sync upsert.
 * Deduplicates `(entityType, entityId)` so PostgreSQL `ON CONFLICT DO UPDATE`
 * never errors with "cannot affect row a second time".
 */
export async function upsertSyncTombstonesTx(
  tx: Prisma.TransactionClient,
  userId: string,
  entries: SyncTombstoneEntry[],
): Promise<void> {
  if (entries.length === 0) return;

  const deduped = new Map<string, SyncTombstoneEntry>();
  for (const entry of entries) {
    const key = `${entry.entityType}:${entry.entityId}`;
    const existing = deduped.get(key);
    if (!existing) {
      deduped.set(key, entry);
    } else if (entry.deletedAt && (!existing.deletedAt || entry.deletedAt > existing.deletedAt)) {
      deduped.set(key, entry);
    }
  }

  const now = new Date();
  const rows = Array.from(deduped.values()).map((entry) =>
    Prisma.sql`(${crypto.randomUUID()}, ${userId}, ${entry.entityType}, ${entry.entityId}, ${entry.deletedAt ?? now})`,
  );

  await tx.$executeRaw`
    INSERT INTO "sync_tombstones" ("id", "userId", "entityType", "entityId", "deletedAt")
    VALUES ${Prisma.join(rows)}
    ON CONFLICT ("userId", "entityType", "entityId")
    DO UPDATE SET "deletedAt" = EXCLUDED."deletedAt"
  `;
}
