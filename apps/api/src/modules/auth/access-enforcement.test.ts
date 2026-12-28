import { describe, expect, it, vi } from 'vitest';
import type { FastifyReply, FastifyRequest } from 'fastify';
import { ADMIN_ERROR_CODES } from '@mindspace/shared';
import {
  assertStorageQuota,
  checkStorageQuota,
  checkWorkspaceLimit,
  hasActiveRestriction,
  isBlockedByReadOnly,
  requireNotRestricted,
} from './access-enforcement.js';

function createMockReply() {
  const reply = {
    statusCode: 200,
    payload: undefined as unknown,
    status(code: number) {
      this.statusCode = code;
      return this;
    },
    send(body: unknown) {
      this.payload = body;
      return this;
    },
  };
  return reply as unknown as FastifyReply & { statusCode: number; payload: any };
}

describe('user access enforcement (restrictions & quotas)', () => {
  it('detects active restrictions accurately', () => {
    expect(hasActiveRestriction(['NO_UPLOADS'], 'NO_UPLOADS')).toBe(true);
    expect(hasActiveRestriction(['NO_UPLOADS'], 'NO_SYNC')).toBe(false);
    expect(hasActiveRestriction([], 'READ_ONLY')).toBe(false);
    expect(hasActiveRestriction(null, 'READ_ONLY')).toBe(false);
  });

  it('blocks mutating methods only when READ_ONLY is active', () => {
    expect(isBlockedByReadOnly(['READ_ONLY'], 'POST')).toBe(true);
    expect(isBlockedByReadOnly(['READ_ONLY'], 'PUT')).toBe(true);
    expect(isBlockedByReadOnly(['READ_ONLY'], 'PATCH')).toBe(true);
    expect(isBlockedByReadOnly(['READ_ONLY'], 'DELETE')).toBe(true);
    expect(isBlockedByReadOnly(['READ_ONLY'], 'GET')).toBe(false);
    expect(isBlockedByReadOnly(['READ_ONLY'], 'HEAD')).toBe(false);
    expect(isBlockedByReadOnly(['NO_UPLOADS'], 'POST')).toBe(false);
  });

  it('requireNotRestricted returns 403 USER_RESTRICTED when matched and passes otherwise', async () => {
    const guard = requireNotRestricted('NO_UPLOADS');

    const blockedReply = createMockReply();
    await guard.call(
      {} as any,
      { userAccess: { restrictions: ['NO_UPLOADS'], storageQuotaBytes: null, workspaceLimit: null } } as FastifyRequest,
      blockedReply,
      vi.fn() as any,
    );
    expect(blockedReply.statusCode).toBe(403);
    expect(blockedReply.payload.error.code).toBe(ADMIN_ERROR_CODES.USER_RESTRICTED);
    expect(blockedReply.payload.error.details.restriction).toBe('NO_UPLOADS');

    const okReply = createMockReply();
    await guard.call(
      {} as any,
      { userAccess: { restrictions: ['NO_SYNC'], storageQuotaBytes: null, workspaceLimit: null } } as FastifyRequest,
      okReply,
      vi.fn() as any,
    );
    expect(okReply.statusCode).toBe(200);
    expect(okReply.payload).toBeUndefined();
  });

  it('checks storage quota using BigInt math including null unlimited and upsert replacement', () => {
    expect(checkStorageQuota(500n, 100n, null).allowed).toBe(true);
    expect(checkStorageQuota(900n, 100n, 1000n).allowed).toBe(true);
    expect(checkStorageQuota(900n, 101n, 1000n).allowed).toBe(false);

    // Retry / overwrite of an existing 300-byte object with a 350-byte object at 1000-byte quota
    const retry = checkStorageQuota(900n, 350n, 1000n, 300n);
    expect(retry.projectedBytes).toBe(950n);
    expect(retry.allowed).toBe(true);

    // Edge case: existingObjectBytes larger than tracked sum should floor at 0n
    const safeFloor = checkStorageQuota(100n, 50n, 100n, 500n);
    expect(safeFloor.projectedBytes).toBe(50n);
    expect(safeFloor.allowed).toBe(true);
  });

  it('checks workspace limit including null unlimited and boundary equality', () => {
    expect(checkWorkspaceLimit(99, null)).toBe(true);
    expect(checkWorkspaceLimit(2, 3)).toBe(true);
    expect(checkWorkspaceLimit(3, 3)).toBe(false);
    expect(checkWorkspaceLimit(4, 3)).toBe(false);
  });

  it('rejects invalid file sizes (NaN, negative, Infinity, fractional) with 400 INVALID_FILE_SIZE', async () => {
    for (const invalidSize of [Number.NaN, -1, Number.POSITIVE_INFINITY, 12.5]) {
      await expect(assertStorageQuota('user-1', invalidSize, 1000n)).rejects.toMatchObject({
        statusCode: 400,
        code: 'INVALID_FILE_SIZE',
      });
    }
  });
});
