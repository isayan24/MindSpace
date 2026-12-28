import { describe, expect, it, vi, beforeEach } from 'vitest';

const mocks = vi.hoisted(() => ({
  acquireUserAdvisoryLock: vi.fn().mockResolvedValue(undefined),
  tx: {
    $executeRaw: vi.fn().mockResolvedValue(1),
    $queryRaw: vi.fn().mockResolvedValue([]),
    node: {
      findUnique: vi.fn(),
      findFirst: vi.fn(),
      deleteMany: vi.fn(),
    },
    resource: {
      findMany: vi.fn().mockResolvedValue([]),
    },
    syncTombstone: {
      create: vi.fn(),
      createMany: vi.fn(),
    },
  },
}));

vi.mock('@mindspace/db', () => ({
  prisma: {
    $transaction: vi.fn((cb: (tx: typeof mocks.tx) => Promise<unknown>) => cb(mocks.tx)),
  },
}));

vi.mock('../auth/access-enforcement.js', () => ({
  acquireUserAdvisoryLock: mocks.acquireUserAdvisoryLock,
}));

vi.mock('../../core/storage/cascade-cleanup.js', () => ({
  cleanupObjectKeysAsync: vi.fn(),
  deleteOwnedObjectsAndReclaimQuotaTx: vi.fn().mockResolvedValue([]),
}));

import { upsertSyncTombstonesTx } from './sync-tombstone.js';
import { deleteNodeRecord } from '../nodes/nodes.repository.js';

describe('tombstone upsert & delete advisory locking', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.tx.$executeRaw.mockResolvedValue(1);
    mocks.tx.$queryRaw.mockResolvedValue([]);
    mocks.tx.resource.findMany.mockResolvedValue([]);
  });

  it('deduplicates entries and uses ON CONFLICT DO UPDATE for tombstones', async () => {
    const t1 = new Date('2026-01-01T00:00:00.000Z');
    const t2 = new Date('2026-02-01T00:00:00.000Z');

    await upsertSyncTombstonesTx(mocks.tx as any, 'user-1', [
      { entityType: 'node', entityId: 'n1', deletedAt: t1 },
      { entityType: 'node', entityId: 'n1', deletedAt: t2 },
    ]);

    expect(mocks.tx.$executeRaw).toHaveBeenCalledTimes(1);
    const sqlCall = mocks.tx.$executeRaw.mock.calls[0];
    expect(sqlCall).toBeDefined();
    const sqlArg = sqlCall?.[0] as { strings?: string[] } | string[];
    const sqlTemplate = Array.isArray(sqlArg) ? sqlArg.join(' ') : (sqlArg?.strings ?? []).join(' ');
    expect(sqlTemplate).toContain('ON CONFLICT ("userId", "entityType", "entityId")');
    expect(sqlTemplate).toContain('DO UPDATE SET "deletedAt" = EXCLUDED."deletedAt"');

    mocks.tx.$executeRaw.mockClear();
    await upsertSyncTombstonesTx(mocks.tx as any, 'user-1', []);
    expect(mocks.tx.$executeRaw).not.toHaveBeenCalled();
  });

  it('acquires workspace advisory lock and skips tombstone on 0-row deleteNodeRecord', async () => {
    mocks.tx.node.findUnique.mockResolvedValue(null);
    mocks.tx.node.findFirst.mockResolvedValue(null);

    await expect(deleteNodeRecord('missing-node', 'user-1')).rejects.toMatchObject({
      code: 'NODE_NOT_FOUND',
    });

    expect(mocks.acquireUserAdvisoryLock).toHaveBeenCalledWith(mocks.tx, 'workspace', 'user-1');
    expect(mocks.tx.syncTombstone.create).not.toHaveBeenCalled();
    expect(mocks.tx.$executeRaw).not.toHaveBeenCalled();
  });
});
