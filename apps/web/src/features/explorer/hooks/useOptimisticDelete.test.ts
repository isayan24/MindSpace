import { describe, it, expect, beforeEach } from 'vitest';
import { QueryClient } from '@tanstack/react-query';
import { getAllDescendantFolderIds } from './useOptimisticDelete';
import type { NodeItem, ResourceItem } from '../../../lib/api';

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

describe('useOptimisticDelete & helpers', () => {
  let queryClient: QueryClient;

  beforeEach(() => {
    queryClient = new QueryClient({
      defaultOptions: {
        queries: { retry: false },
      },
    });
  });

  describe('getAllDescendantFolderIds', () => {
    it('returns empty set when given empty folderIds', () => {
      const result = getAllDescendantFolderIds([], queryClient);
      expect(result.size).toBe(0);
    });

    it('recursively gathers nested child folder IDs from cached nodes', () => {
      const rootNodes: NodeItem[] = [
        createMockNode({ id: 'folder-root-1', name: 'Root 1' }),
        createMockNode({ id: 'folder-root-2', name: 'Root 2' }),
      ];

      const childNodes: NodeItem[] = [
        createMockNode({
          id: 'folder-child-1a',
          parentNodeId: 'folder-root-1',
          name: 'Child 1A',
        }),
        createMockNode({
          id: 'folder-grandchild-1a1',
          parentNodeId: 'folder-child-1a',
          name: 'Grandchild 1A1',
        }),
        createMockNode({
          id: 'folder-child-2a',
          parentNodeId: 'folder-root-2',
          name: 'Child 2A',
        }),
      ];

      queryClient.setQueryData(['nodes', 'ws-1'], rootNodes);
      queryClient.setQueryData(['nodes', 'ws-1', 'all'], [...rootNodes, ...childNodes]);

      // Deleting folder-root-1 should return folder-root-1, folder-child-1a, folder-grandchild-1a1
      const descendants = getAllDescendantFolderIds(['folder-root-1'], queryClient);
      expect(descendants.has('folder-root-1')).toBe(true);
      expect(descendants.has('folder-child-1a')).toBe(true);
      expect(descendants.has('folder-grandchild-1a1')).toBe(true);
      expect(descendants.has('folder-root-2')).toBe(false);
      expect(descendants.has('folder-child-2a')).toBe(false);
      expect(descendants.size).toBe(3);
    });

    it('handles multiple selected folders simultaneously', () => {
      const nodes: NodeItem[] = [
        createMockNode({ id: 'f-1', name: 'F1' }),
        createMockNode({ id: 'f-2', name: 'F2' }),
        createMockNode({ id: 'f-1-sub', parentNodeId: 'f-1', name: 'F1-Sub' }),
        createMockNode({ id: 'f-2-sub', parentNodeId: 'f-2', name: 'F2-Sub' }),
        createMockNode({ id: 'f-3', name: 'F3' }),
      ];

      queryClient.setQueryData(['nodes', 'ws-1', 'all'], nodes);

      const descendants = getAllDescendantFolderIds(['f-1', 'f-2'], queryClient);
      expect(descendants.size).toBe(4);
      expect(descendants.has('f-1')).toBe(true);
      expect(descendants.has('f-1-sub')).toBe(true);
      expect(descendants.has('f-2')).toBe(true);
      expect(descendants.has('f-2-sub')).toBe(true);
      expect(descendants.has('f-3')).toBe(false);
    });
  });

  describe('optimistic cache eviction simulation', () => {
    it('evicts target resources and all nested resources of target folders', () => {
      const resources: ResourceItem[] = [
        createMockResource({ id: 'r-1', title: 'R1', type: 'TEXT', parentNodeId: null }),
        createMockResource({ id: 'r-2', title: 'R2', type: 'URL', parentNodeId: 'f-1' }),
        createMockResource({ id: 'r-3', title: 'R3', type: 'FILE', parentNodeId: 'f-1-sub' }),
        createMockResource({ id: 'r-4', title: 'R4', type: 'IMAGE', parentNodeId: 'f-2' }),
      ];

      queryClient.setQueryData(['resources', 'ws-1', null], resources);

      const targetResourceIds = new Set(['r-1']);
      const allTargetFolderIds = new Set(['f-1', 'f-1-sub']);

      // Evict using same filter logic as in useOptimisticDelete
      queryClient.setQueriesData<ResourceItem[]>({ queryKey: ['resources'] }, (old) => {
        if (!old || !Array.isArray(old)) return old;
        return old.filter(
          (r) =>
            !targetResourceIds.has(r.id) &&
            (!r.parentNodeId || !allTargetFolderIds.has(r.parentNodeId))
        );
      });

      const updated = queryClient.getQueryData<ResourceItem[]>(['resources', 'ws-1', null]);
      expect(updated).toBeDefined();
      // Only r-4 (inside f-2) remains
      expect(updated?.map((r) => r.id)).toEqual(['r-4']);
    });

    it('rolls back cache to exact snapshot upon error', () => {
      const originalResources: ResourceItem[] = [
        createMockResource({ id: 'r-1', title: 'R1', type: 'TEXT' }),
        createMockResource({ id: 'r-2', title: 'R2', type: 'URL' }),
      ];

      queryClient.setQueryData(['resources', 'ws-1', null], originalResources);

      // 1. Take snapshot
      const snapshot = queryClient.getQueriesData<ResourceItem[]>({ queryKey: ['resources'] });

      // 2. Optimistically clear
      queryClient.setQueryData(['resources', 'ws-1', null], []);
      expect(queryClient.getQueryData(['resources', 'ws-1', null])).toEqual([]);

      // 3. Rollback on simulated error
      for (const [key, data] of snapshot) {
        queryClient.setQueryData(key, data);
      }

      // 4. Verify restored
      expect(queryClient.getQueryData(['resources', 'ws-1', null])).toEqual(originalResources);
    });
  });
});
