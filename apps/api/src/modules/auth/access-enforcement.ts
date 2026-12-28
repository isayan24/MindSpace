import type { FastifyReply, FastifyRequest, preHandlerHookHandler } from 'fastify';
import { ADMIN_ERROR_CODES, type UserRestriction } from '@mindspace/shared';
import { prisma, type Prisma } from '@mindspace/db';
import { AppError } from '../../core/errors/index.js';

export const MUTATING_HTTP_METHODS = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);

export interface UserAccessContext {
  restrictions: UserRestriction[];
  storageQuotaBytes: bigint | null;
  workspaceLimit: number | null;
}

const RESTRICTION_MESSAGES: Record<UserRestriction, string> = {
  READ_ONLY: 'Your account is currently in read-only mode.',
  NO_UPLOADS: 'File and media uploads are currently disabled for your account.',
  NO_SYNC: 'Cloud sync push is currently disabled for your account.',
  NO_URL_SCRAPE: 'Saving URL resources is currently disabled for your account.',
};

export function hasActiveRestriction(
  restrictions: readonly string[] | null | undefined,
  restriction: UserRestriction,
): boolean {
  if (!restrictions || restrictions.length === 0) return false;
  return restrictions.includes(restriction);
}

export function isBlockedByReadOnly(
  restrictions: readonly string[] | null | undefined,
  method: string,
): boolean {
  return MUTATING_HTTP_METHODS.has(method.toUpperCase()) && hasActiveRestriction(restrictions, 'READ_ONLY');
}

export function getRestrictionMessage(restriction: UserRestriction): string {
  return RESTRICTION_MESSAGES[restriction];
}

/**
 * Route-level preHandler enforcing a specific `UserRestriction`.
 * Runs after `authenticate`, reading live restrictions attached to `request.userAccess`.
 */
export function requireNotRestricted(restriction: UserRestriction): preHandlerHookHandler {
  return async (request: FastifyRequest, reply: FastifyReply) => {
    const restrictions = request.userAccess?.restrictions;
    if (hasActiveRestriction(restrictions, restriction)) {
      return reply.status(403).send({
        error: {
          code: ADMIN_ERROR_CODES.USER_RESTRICTED,
          message: getRestrictionMessage(restriction),
          details: { restriction },
        },
      });
    }
  };
}

export function checkStorageQuota(
  usedBytes: bigint,
  incomingBytes: bigint,
  quotaBytes: bigint | null,
  existingObjectBytes: bigint = 0n,
): { allowed: boolean; projectedBytes: bigint; quotaBytes: bigint | null } {
  const effectiveUsed = usedBytes > existingObjectBytes ? usedBytes - existingObjectBytes : 0n;
  const projectedBytes = effectiveUsed + (incomingBytes > 0n ? incomingBytes : 0n);
  if (quotaBytes === null) {
    return { allowed: true, projectedBytes, quotaBytes: null };
  }
  return {
    allowed: projectedBytes <= quotaBytes,
    projectedBytes,
    quotaBytes,
  };
}

export function validateIncomingSizeBytes(incomingSizeBytes: number): bigint {
  if (
    typeof incomingSizeBytes !== 'number' ||
    !Number.isFinite(incomingSizeBytes) ||
    incomingSizeBytes < 0 ||
    !Number.isInteger(incomingSizeBytes)
  ) {
    throw new AppError('Invalid file size.', 400, 'INVALID_FILE_SIZE');
  }
  return BigInt(incomingSizeBytes);
}

/**
 * Transaction-scoped PostgreSQL advisory lock preventing concurrent quota/limit overshoot
 * for the same user. Automatically released when the transaction commits or rolls back.
 */
export async function acquireUserAdvisoryLock(
  tx: Prisma.TransactionClient,
  scope: 'storage' | 'workspace',
  userId: string,
): Promise<void> {
  const lockKey = `mindspace:${scope}:${userId}`;
  await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${lockKey}, 0))`;
}

export async function assertStorageQuota(
  userId: string,
  incomingSizeBytes: number,
  quotaBytes: bigint | null | undefined,
  existingObjectBytes: bigint = 0n,
): Promise<void> {
  const incoming = validateIncomingSizeBytes(incomingSizeBytes);
  if (quotaBytes === null || quotaBytes === undefined) return;

  // O(1) lookup via maintained User.storageUsedBytes counter (replaces O(N) SUM on objects)
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { storageUsedBytes: true },
  });
  const usedBytes = user?.storageUsedBytes ?? 0n;
  const check = checkStorageQuota(usedBytes, incoming, quotaBytes, existingObjectBytes);

  if (!check.allowed) {
    throw new AppError(
      'Storage quota exceeded for your account.',
      413,
      ADMIN_ERROR_CODES.STORAGE_QUOTA_EXCEEDED,
      {
        usedBytes: usedBytes.toString(),
        incomingBytes: incoming.toString(),
        quotaBytes: quotaBytes.toString(),
      },
    );
  }
}

/**
 * Atomically enforces `storageQuotaBytes`, creates the `Object` row, and updates
 * `User.storageUsedBytes` inside a transaction guarded by a per-user advisory lock.
 */
export async function createObjectWithQuota(
  data: Prisma.ObjectUncheckedCreateInput,
  fallbackQuotaBytes?: bigint | null,
) {
  const incomingBytes =
    typeof data.sizeBytes === 'bigint'
      ? (() => {
          if (data.sizeBytes < 0n) {
            throw new AppError('Invalid file size.', 400, 'INVALID_FILE_SIZE');
          }
          return data.sizeBytes;
        })()
      : validateIncomingSizeBytes(data.sizeBytes);

  return prisma.$transaction(async (tx) => {
    await acquireUserAdvisoryLock(tx, 'storage', data.userId);

    const user = await tx.user.findUnique({
      where: { id: data.userId },
      select: { storageUsedBytes: true, storageQuotaBytes: true },
    });
    const usedBytes = user?.storageUsedBytes ?? 0n;
    const effectiveQuota = user ? user.storageQuotaBytes : (fallbackQuotaBytes ?? null);
    const check = checkStorageQuota(usedBytes, incomingBytes, effectiveQuota, 0n);

    if (!check.allowed) {
      throw new AppError(
        'Storage quota exceeded for your account.',
        413,
        ADMIN_ERROR_CODES.STORAGE_QUOTA_EXCEEDED,
        {
          usedBytes: usedBytes.toString(),
          incomingBytes: incomingBytes.toString(),
          quotaBytes: effectiveQuota!.toString(),
        },
      );
    }

    const created = await tx.object.create({ data });
    await tx.user.update({
      where: { id: data.userId },
      data: { storageUsedBytes: check.projectedBytes },
    });
    return created;
  });
}

/**
 * Atomically deletes an `Object` row and decrements `User.storageUsedBytes` (floored at 0).
 */
export async function deleteObjectWithQuota(objectId: string) {
  return prisma.$transaction(async (tx) => {
    const existing = await tx.object.findUnique({
      where: { id: objectId },
      select: { id: true, userId: true, sizeBytes: true },
    });
    if (!existing) {
      return null;
    }

    await acquireUserAdvisoryLock(tx, 'storage', existing.userId);
    const deleteResult = await tx.object.deleteMany({
      where: { id: objectId, userId: existing.userId },
    });
    if (deleteResult.count === 0) {
      return null;
    }

    const user = await tx.user.findUnique({
      where: { id: existing.userId },
      select: { storageUsedBytes: true },
    });
    const nextUsed =
      (user?.storageUsedBytes ?? 0n) > existing.sizeBytes
        ? (user?.storageUsedBytes ?? 0n) - existing.sizeBytes
        : 0n;
    await tx.user.update({
      where: { id: existing.userId },
      data: { storageUsedBytes: nextUsed },
    });
    return existing;
  });
}

export function checkWorkspaceLimit(currentCount: number, workspaceLimit: number | null): boolean {
  if (workspaceLimit === null) return true;
  return currentCount < workspaceLimit;
}

export async function assertWorkspaceLimit(
  userId: string,
  workspaceLimit: number | null | undefined,
): Promise<void> {
  if (workspaceLimit === null || workspaceLimit === undefined) return;

  const currentCount = await prisma.workspace.count({ where: { userId } });
  if (!checkWorkspaceLimit(currentCount, workspaceLimit)) {
    throw new AppError(
      `Workspace limit reached (${workspaceLimit}).`,
      403,
      ADMIN_ERROR_CODES.WORKSPACE_LIMIT_REACHED,
      {
        currentCount,
        workspaceLimit,
      },
    );
  }
}
