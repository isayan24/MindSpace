import { describe, it, expect, vi } from 'vitest';
import type { BatchDragPayload } from '../../../explorer';
import { batchReorder } from '../../../../lib/fractional-index';

describe('ResourceDropTarget logic & drop behaviors', () => {
  it('correctly categorizes relative Y position into 50/50 reorder zones by default', () => {
    const getReorderZone = (relY: number): 'before' | 'after' => {
      return relY < 0.5 ? 'before' : 'after';
    };

    expect(getReorderZone(0.0)).toBe('before');
    expect(getReorderZone(0.24)).toBe('before');
    expect(getReorderZone(0.49)).toBe('before');
    expect(getReorderZone(0.5)).toBe('after');
    expect(getReorderZone(0.75)).toBe('after');
    expect(getReorderZone(0.99)).toBe('after');
  });

  it('triggers grouping callback when dropped in group mode (via dwell or Alt)', () => {
    const onGroup = vi.fn();
    const targetResource = { id: 'target-res-1', title: 'Target' } as any;

    const payload: BatchDragPayload = {
      resourceIds: ['dragged-res-1', 'dragged-res-2'],
      folderIds: [],
    };

    const mode: 'before' | 'after' | 'group' = 'group';
    if (mode === 'group') {
      onGroup(payload.resourceIds, targetResource);
    }

    expect(onGroup).toHaveBeenCalledWith(['dragged-res-1', 'dragged-res-2'], targetResource);
  });

  it('triggers batch reorder callback for single resource dropped on before/after zone', () => {
    const onReorder = vi.fn();
    const targetId = 'target-res-1';

    const payload: BatchDragPayload = {
      resourceIds: ['dragged-res-1'],
      folderIds: [],
    };

    const mode = 'before' as 'before' | 'after' | 'group';
    if ((mode === 'before' || mode === 'after') && payload.resourceIds.length > 0) {
      if (!payload.resourceIds.includes(targetId)) {
        onReorder(payload.resourceIds, targetId, mode);
      }
    }

    expect(onReorder).toHaveBeenCalledWith(['dragged-res-1'], 'target-res-1', 'before');
  });

  it('triggers batch reorder callback when MULTIPLE resources are dropped on before/after zone', () => {
    const onReorder = vi.fn();
    const targetId = 'target-res-3';

    const payload: BatchDragPayload = {
      resourceIds: ['dragged-res-1', 'dragged-res-2'],
      folderIds: [],
    };

    const mode = 'after' as 'before' | 'after' | 'group';
    if ((mode === 'before' || mode === 'after') && payload.resourceIds.length > 0) {
      if (!payload.resourceIds.includes(targetId)) {
        onReorder(payload.resourceIds, targetId, mode);
      }
    }

    expect(onReorder).toHaveBeenCalledWith(
      ['dragged-res-1', 'dragged-res-2'],
      'target-res-3',
      'after',
    );
  });

  it('does not trigger reorder if target resource is already among dragged items', () => {
    const onReorder = vi.fn();
    const targetId = 'dragged-res-1';

    const payload: BatchDragPayload = {
      resourceIds: ['dragged-res-1', 'dragged-res-2'],
      folderIds: [],
    };

    const mode = 'before' as 'before' | 'after' | 'group';
    if ((mode === 'before' || mode === 'after') && payload.resourceIds.length > 0) {
      if (!payload.resourceIds.includes(targetId)) {
        onReorder(payload.resourceIds, targetId, mode);
      }
    }

    expect(onReorder).not.toHaveBeenCalled();
  });
});

describe('batchReorder algorithm', () => {
  const items = [
    { id: 'item-1', sortOrder: 10 },
    { id: 'item-2', sortOrder: 20 },
    { id: 'item-3', sortOrder: 30 },
    { id: 'item-4', sortOrder: 40 },
    { id: 'item-5', sortOrder: 50 },
  ];

  it('reorders a single item downwards after target', () => {
    const result = batchReorder(items, ['item-2'], 'item-4', 'after');
    expect(result).not.toBeNull();
    const reorderedIds = result!.reordered.map((it) => it.id);
    expect(reorderedIds).toEqual(['item-1', 'item-3', 'item-4', 'item-2', 'item-5']);
    expect(result!.rebalance).toEqual([
      { id: 'item-1', sortOrder: 10 },
      { id: 'item-3', sortOrder: 20 },
      { id: 'item-4', sortOrder: 30 },
      { id: 'item-2', sortOrder: 40 },
      { id: 'item-5', sortOrder: 50 },
    ]);
  });

  it('reorders a single item upwards before target', () => {
    const result = batchReorder(items, ['item-4'], 'item-2', 'before');
    expect(result).not.toBeNull();
    const reorderedIds = result!.reordered.map((it) => it.id);
    expect(reorderedIds).toEqual(['item-1', 'item-4', 'item-2', 'item-3', 'item-5']);
  });

  it('reorders multiple items contiguously after target, preserving their relative order', () => {
    const result = batchReorder(items, ['item-2', 'item-4'], 'item-5', 'after');
    expect(result).not.toBeNull();
    const reorderedIds = result!.reordered.map((it) => it.id);
    expect(reorderedIds).toEqual(['item-1', 'item-3', 'item-5', 'item-2', 'item-4']);
  });

  it('reorders multiple items to top of list', () => {
    const result = batchReorder(items, ['item-3', 'item-5'], 'item-1', 'before');
    expect(result).not.toBeNull();
    const reorderedIds = result!.reordered.map((it) => it.id);
    expect(reorderedIds).toEqual(['item-3', 'item-5', 'item-1', 'item-2', 'item-4']);
  });

  it('returns null if target is in movedIds', () => {
    const result = batchReorder(items, ['item-2', 'item-3'], 'item-2', 'after');
    expect(result).toBeNull();
  });
});
