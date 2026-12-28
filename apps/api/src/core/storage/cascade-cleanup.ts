import type { Prisma } from '@mindspace/db';
import { deleteObject } from './s3.js';
import { acquireUserAdvisoryLock } from '../../modules/auth/access-enforcement.js';

/**
 * Deletes owned `Object` rows inside an existing Prisma transaction,
 * atomically decrements `User.storageUsedBytes` (floored at 0) under the
 * per-user advisory lock, and returns S3 object keys to delete post-commit.
 *
 * IMPORTANT: Callers MUST delete the referencing `Resource` / `Node` / `Workspace`
 * rows BEFORE invoking this helper inside the same transaction; otherwise the
 * shared-reference check below will treat those rows as still alive and skip cleanup.
 */
export async function deleteOwnedObjectsAndReclaimQuotaTx(
  tx: Prisma.TransactionClient,
  userId: string,
  objectIds: string[],
): Promise<string[]> {
  const uniqueIds = Array.from(new Set(objectIds.filter(Boolean)));
  if (uniqueIds.length === 0) return [];

  await acquireUserAdvisoryLock(tx, 'storage', userId);

  // Keep any object still referenced by another surviving resource for this user
  const stillReferenced = await tx.resource.findMany({
    where: { objectId: { in: uniqueIds }, userId },
    select: { objectId: true },
  });
  const referencedIds = new Set(
    stillReferenced.map((r) => r.objectId).filter((id): id is string => Boolean(id)),
  );
  const deletableIds = uniqueIds.filter((id) => !referencedIds.has(id));
  if (deletableIds.length === 0) return [];

  const ownedObjects = await tx.object.findMany({
    where: { id: { in: deletableIds }, userId },
    select: { id: true, objectKey: true, sizeBytes: true },
  });

  if (ownedObjects.length === 0) return [];

  const totalFreed = ownedObjects.reduce((sum, obj) => sum + (obj.sizeBytes > 0n ? obj.sizeBytes : 0n), 0n);

  await tx.object.deleteMany({
    where: { id: { in: ownedObjects.map((o) => o.id) }, userId },
  });

  if (totalFreed > 0n) {
    const user = await tx.user.findUnique({
      where: { id: userId },
      select: { storageUsedBytes: true },
    });
    const currentUsed = user?.storageUsedBytes ?? 0n;
    const nextUsed = currentUsed > totalFreed ? currentUsed - totalFreed : 0n;
    await tx.user.update({
      where: { id: userId },
      data: { storageUsedBytes: nextUsed },
    });
  }

  return ownedObjects.map((o) => o.objectKey);
}

/**
 * Best-effort post-commit S3 cleanup for object keys removed from PostgreSQL.
 */
export function cleanupObjectKeysAsync(objectKeys: string[]): void {
  if (objectKeys.length === 0) return;
  setImmediate(async () => {
    for (const key of objectKeys) {
      try {
        await deleteObject(key);
      } catch (err) {
        console.warn(`[StorageCleanup] Failed to delete S3 key ${key}:`, err);
      }
    }
  });
}
