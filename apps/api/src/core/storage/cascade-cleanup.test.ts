import { describe, it, expect, vi } from 'vitest';
import { deleteOwnedObjectsAndReclaimQuotaTx } from './cascade-cleanup.js';

describe('deleteOwnedObjectsAndReclaimQuotaTx', () => {
  it('preserves objects still referenced by surviving resources', async () => {
    const deleteMany = vi.fn().mockResolvedValue({ count: 1 });
    const updateUser = vi.fn().mockResolvedValue({});
    const tx = {
      $executeRaw: vi.fn().mockResolvedValue(1),
      resource: {
        findMany: vi.fn().mockResolvedValue([{ objectId: 'obj-shared' }]),
      },
      object: {
        findMany: vi.fn().mockResolvedValue([
          { id: 'obj-unshared', objectKey: 'users/u1/a.png', sizeBytes: 500n },
        ]),
        deleteMany,
      },
      user: {
        findUnique: vi.fn().mockResolvedValue({ storageUsedBytes: 1200n }),
        update: updateUser,
      },
    } as any;

    const keys = await deleteOwnedObjectsAndReclaimQuotaTx(tx, 'u1', ['obj-shared', 'obj-unshared']);

    expect(keys).toEqual(['users/u1/a.png']);
    expect(tx.object.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: { in: ['obj-unshared'] }, userId: 'u1' },
      }),
    );
    expect(deleteMany).toHaveBeenCalledWith({
      where: { id: { in: ['obj-unshared'] }, userId: 'u1' },
    });
    expect(updateUser).toHaveBeenCalledWith({
      where: { id: 'u1' },
      data: { storageUsedBytes: 700n },
    });
  });

  it('returns empty array and skips deletes when all objects remain referenced', async () => {
    const tx = {
      $executeRaw: vi.fn().mockResolvedValue(1),
      resource: {
        findMany: vi.fn().mockResolvedValue([{ objectId: 'obj-1' }]),
      },
      object: {
        findMany: vi.fn(),
        deleteMany: vi.fn(),
      },
      user: {
        findUnique: vi.fn(),
        update: vi.fn(),
      },
    } as any;

    const keys = await deleteOwnedObjectsAndReclaimQuotaTx(tx, 'u1', ['obj-1']);
    expect(keys).toEqual([]);
    expect(tx.object.findMany).not.toHaveBeenCalled();
    expect(tx.object.deleteMany).not.toHaveBeenCalled();
  });
});
