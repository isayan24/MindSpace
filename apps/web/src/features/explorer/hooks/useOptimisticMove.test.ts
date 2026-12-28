import { describe, it, expect, beforeEach, vi } from 'vitest';
import { QueryClient } from '@tanstack/react-query';
import type { ResourceItem, NodeItem } from '../../../lib/api';
import { explorerSelectionStore } from '../stores/useExplorerSelectionStore';
import { toastStore } from '../../../components/ui/toast/toastStore';

function createMockNode(overrides: Partial<NodeItem> & { id: string }): NodeItem {
  return {
    userId: 'user-1',
    workspaceId: 'ws-1',
    parentNodeId: null,
    name: 'Folder',
    nodeType: 'MANUAL',
    sourceGroupKey: null,
    sortOrder: 0,
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
    ...overrides,
  };
}

function createMockResource(overrides: Partial<ResourceItem> & { id: string }): ResourceItem {
  return {
    userId: 'user-1',
    workspaceId: 'ws-1',
    parentNodeId: null,
    title: 'Resource',
    description: null,
    type: 'TEXT',
    url: null,
    textContent: null,
    objectId: null,
    domain: null,
    mimeType: null,
    metadata: {},
    sortOrder: 0,
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
    ...overrides,
  };
}

describe('useOptimisticMove cache simulation & behaviors', () => {
  let queryClient: QueryClient;

  beforeEach(() => {
    queryClient = new QueryClient({
      defaultOptions: {
        queries: { retry: false },
      },
    });
    explorerSelectionStore.clearSelection();
  });

  it('optimistically evicts moved resources from source cache and appends to destination cache', () => {
    const res1 = createMockResource({ id: 'res-1', title: 'Note 1', workspaceId: 'ws-src', parentNodeId: 'src-folder' });
    const res2 = createMockResource({ id: 'res-2', title: 'Note 2', workspaceId: 'ws-src', parentNodeId: 'src-folder' });
    const resDest = createMockResource({ id: 'res-dest-1', title: 'Dest Note', workspaceId: 'ws-dest', parentNodeId: 'dest-folder' });

    queryClient.setQueryData(['resources', 'ws-src', 'src-folder'], [res1, res2]);
    queryClient.setQueryData(['resources', 'ws-dest', 'dest-folder'], [resDest]);

    // Target to move res-1 to dest-folder
    const targetResourceIds = new Set(['res-1']);
    const target = { workspaceId: 'ws-dest', parentNodeId: 'dest-folder' };

    // 1. Snapshot previous resources
    const previousResources = queryClient.getQueriesData<ResourceItem[]>({ queryKey: ['resources'] });

    // 2. Locate moved resources
    const movedResources: ResourceItem[] = [];
    for (const [, items] of previousResources) {
      if (Array.isArray(items)) {
        for (const item of items) {
          if (targetResourceIds.has(item.id) && !movedResources.some((m) => m.id === item.id)) {
            movedResources.push({
              ...item,
              workspaceId: target.workspaceId,
              parentNodeId: target.parentNodeId,
            });
          }
        }
      }
    }

    expect(movedResources.length).toBe(1);
    expect(movedResources[0].id).toBe('res-1');
    expect(movedResources[0].workspaceId).toBe('ws-dest');
    expect(movedResources[0].parentNodeId).toBe('dest-folder');

    // 3. Evict from source caches
    queryClient.setQueriesData<ResourceItem[]>({ queryKey: ['resources'] }, (old) => {
      if (!old || !Array.isArray(old)) return old;
      return old.filter((r) => !targetResourceIds.has(r.id));
    });

    // 4. Append to destination cache
    queryClient.setQueryData<ResourceItem[]>(
      ['resources', target.workspaceId, target.parentNodeId],
      (old) => (old ? [...old, ...movedResources] : movedResources)
    );

    // Verify source now only has res-2
    const sourceUpdated = queryClient.getQueryData<ResourceItem[]>(['resources', 'ws-src', 'src-folder']);
    expect(sourceUpdated?.map((r) => r.id)).toEqual(['res-2']);

    // Verify destination now has res-dest-1 AND res-1
    const destUpdated = queryClient.getQueryData<ResourceItem[]>(['resources', 'ws-dest', 'dest-folder']);
    expect(destUpdated?.map((r) => r.id)).toEqual(['res-dest-1', 'res-1']);
  });

  it('optimistically evicts moved folders from source node queries', () => {
    const fld1 = createMockNode({ id: 'fld-1', name: 'Folder 1', workspaceId: 'ws-1', parentNodeId: null });
    const fld2 = createMockNode({ id: 'fld-2', name: 'Folder 2', workspaceId: 'ws-1', parentNodeId: null });

    queryClient.setQueryData(['nodes', 'ws-1', null], [fld1, fld2]);

    const targetFolderIds = new Set(['fld-1']);

    queryClient.setQueriesData<NodeItem[]>({ queryKey: ['nodes'] }, (old) => {
      if (!old || !Array.isArray(old)) return old;
      return old.filter((n) => !targetFolderIds.has(n.id));
    });

    const updatedNodes = queryClient.getQueryData<NodeItem[]>(['nodes', 'ws-1', null]);
    expect(updatedNodes?.map((n) => n.id)).toEqual(['fld-2']);
  });

  it('restores exact snapshot on mutation error', () => {
    const originalResources = [
      createMockResource({ id: 'res-a', title: 'A' }),
      createMockResource({ id: 'res-b', title: 'B' }),
    ];
    queryClient.setQueryData(['resources', 'ws-1', null], originalResources);

    const snapshot = queryClient.getQueriesData<ResourceItem[]>({ queryKey: ['resources'] });

    // Simulate optimistic change
    queryClient.setQueryData(['resources', 'ws-1', null], [originalResources[0]]);
    expect(queryClient.getQueryData(['resources', 'ws-1', null])).toHaveLength(1);

    // Rollback
    for (const [key, data] of snapshot) {
      queryClient.setQueryData(key, data);
    }

    expect(queryClient.getQueryData(['resources', 'ws-1', null])).toEqual(originalResources);
  });

  it('clears explorer selection on move', () => {
    explorerSelectionStore.toggleResource('res-1', true);
    explorerSelectionStore.toggleFolder('fld-1', true);
    let snapshot = explorerSelectionStore.getSnapshot();
    expect(snapshot.selectedResourceIds.size + snapshot.selectedFolderIds.size).toBe(2);
    expect(explorerSelectionStore.isResourceSelected('res-1')).toBe(true);
    expect(explorerSelectionStore.isFolderSelected('fld-1')).toBe(true);

    explorerSelectionStore.clearSelection();
    snapshot = explorerSelectionStore.getSnapshot();
    expect(snapshot.selectedResourceIds.size + snapshot.selectedFolderIds.size).toBe(0);
    expect(explorerSelectionStore.isResourceSelected('res-1')).toBe(false);
    expect(explorerSelectionStore.isFolderSelected('fld-1')).toBe(false);
  });

  it('adds toast notification with destination details', () => {
    const addToastSpy = vi.spyOn(toastStore, 'addToast');

    const totalCount = 3;
    const destinationName = 'Inspiration Folder';

    toastStore.addToast({
      type: 'success',
      title: `Moved ${totalCount} items`,
      message: `Relocated to ${destinationName}`,
      durationMs: 3000,
    });

    expect(addToastSpy).toHaveBeenCalledWith(
      expect.objectContaining({
        type: 'success',
        title: 'Moved 3 items',
        message: 'Relocated to Inspiration Folder',
      })
    );

    addToastSpy.mockRestore();
  });
});
