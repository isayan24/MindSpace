import { useCallback } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api, type ResourceItem, type NodeItem, type WorkspaceItem } from '../../../lib/api';
import { explorerSelectionStore } from '../stores/useExplorerSelectionStore';
import { toastStore } from '../../../components/ui/toast/toastStore';

export interface OptimisticMoveTarget {
  resourceIds?: string[];
  folderIds?: string[];
  target: {
    workspaceId: string | null;
    parentNodeId?: string | null;
  };
  destinationName?: string;
  onSuccess?: () => void;
  onError?: (err: Error) => void;
}

export interface UseOptimisticMoveOptions {
  onSuccess?: () => void;
  onError?: (err: Error) => void;
}

export function useOptimisticMove(defaultOptions?: UseOptimisticMoveOptions) {
  const queryClient = useQueryClient();

  const mutation = useMutation({
    mutationFn: async (payload: OptimisticMoveTarget) => {
      const resIds = payload.resourceIds || [];
      const fldIds = payload.folderIds || [];

      if (resIds.length === 0 && fldIds.length === 0) {
        return { success: true, movedResourcesCount: 0, movedFoldersCount: 0 };
      }

      if (resIds.length === 1 && fldIds.length === 0) {
        await api.resources.move(resIds[0], {
          workspaceId: payload.target.workspaceId,
          parentNodeId: payload.target.parentNodeId ?? null,
        });
        return { success: true, movedResourcesCount: 1, movedFoldersCount: 0 };
      } else if (fldIds.length === 1 && resIds.length === 0) {
        await api.nodes.move(fldIds[0], {
          workspaceId: payload.target.workspaceId ?? undefined,
          parentNodeId: payload.target.parentNodeId ?? null,
        });
        return { success: true, movedResourcesCount: 0, movedFoldersCount: 1 };
      } else {
        return api.batch.move({
          resourceIds: resIds,
          folderIds: fldIds,
          target: {
            workspaceId: payload.target.workspaceId,
            parentNodeId: payload.target.parentNodeId ?? null,
          },
        });
      }
    },
    onMutate: async (payload: OptimisticMoveTarget) => {
      const targetResourceIds = new Set(payload.resourceIds || []);
      const targetFolderIds = new Set(payload.folderIds || []);

      // 1. Cancel in-flight queries
      await queryClient.cancelQueries({ queryKey: ['resources'] });
      await queryClient.cancelQueries({ queryKey: ['nodes'] });
      await queryClient.cancelQueries({ queryKey: ['node'] });
      await queryClient.cancelQueries({ queryKey: ['workspaces'] });

      // 2. Snapshot current caches for rollback
      const previousResources = queryClient.getQueriesData<ResourceItem[]>({ queryKey: ['resources'] });
      const previousNodes = queryClient.getQueriesData<NodeItem[]>({ queryKey: ['nodes'] });
      const previousNodeDetails = queryClient.getQueriesData<unknown>({ queryKey: ['node'] });
      const previousWorkspaces = queryClient.getQueriesData<WorkspaceItem[]>({ queryKey: ['workspaces'] });

      // 3. Find full objects of moved resources from cached snapshots
      const movedResources: ResourceItem[] = [];
      for (const [, items] of previousResources) {
        if (Array.isArray(items)) {
          for (const item of items) {
            if (targetResourceIds.has(item.id) && !movedResources.some((m) => m.id === item.id)) {
              movedResources.push({
                ...item,
                workspaceId: payload.target.workspaceId,
                parentNodeId: payload.target.parentNodeId ?? null,
              });
            }
          }
        }
      }

      // 4. Optimistically evict moved resources from queries where they no longer belong
      queryClient.setQueriesData<ResourceItem[]>({ queryKey: ['resources'] }, (old) => {
        if (!old || !Array.isArray(old)) return old;
        return old.filter((r) => !targetResourceIds.has(r.id));
      });

      // 5. Only append to destination resource query if it is ALREADY loaded in cache
      // (never fabricate a partial cache entry containing only the moved items)
      if (movedResources.length > 0) {
        if (payload.target.workspaceId) {
          queryClient.setQueryData<ResourceItem[]>(
            ['resources', payload.target.workspaceId, payload.target.parentNodeId ?? null],
            (old) => (Array.isArray(old) ? [...old, ...movedResources] : old)
          );
        } else {
          queryClient.setQueryData<ResourceItem[]>(
            ['resources', 'unorganized'],
            (old) => (Array.isArray(old) ? [...old, ...movedResources] : old)
          );
        }
      }

      // 6. Optimistically evict moved folders from source queries
      queryClient.setQueriesData<NodeItem[]>({ queryKey: ['nodes'] }, (old) => {
        if (!old || !Array.isArray(old)) return old;
        return old.filter((n) => !targetFolderIds.has(n.id));
      });

      // 7. Clear multi-selection in explorer selection store
      explorerSelectionStore.clearSelection();

      return {
        previousResources,
        previousNodes,
        previousNodeDetails,
        previousWorkspaces,
      };
    },
    onSuccess: (_data, payload) => {
      const totalCount = (payload.resourceIds?.length || 0) + (payload.folderIds?.length || 0);
      if (payload.destinationName && totalCount > 0) {
        toastStore.addToast({
          type: 'success',
          title: `Moved ${totalCount} ${totalCount === 1 ? 'item' : 'items'}`,
          message: `Relocated to ${payload.destinationName}`,
          durationMs: 3000,
        });
      }
    },
    onError: (err: Error, _payload, context) => {
      // Rollback snapshots on error
      if (context?.previousResources) {
        for (const [key, data] of context.previousResources) {
          queryClient.setQueryData(key, data);
        }
      }
      if (context?.previousNodes) {
        for (const [key, data] of context.previousNodes) {
          queryClient.setQueryData(key, data);
        }
      }
      if (context?.previousNodeDetails) {
        for (const [key, data] of context.previousNodeDetails) {
          queryClient.setQueryData(key, data);
        }
      }
      if (context?.previousWorkspaces) {
        for (const [key, data] of context.previousWorkspaces) {
          queryClient.setQueryData(key, data);
        }
      }

      toastStore.addToast({
        type: 'error',
        title: 'Move failed',
        message: err.message || 'Items could not be moved and have been restored to their original locations.',
      });
    },
    onSettled: () => {
      // Silently sync server counts and caches
      queryClient.invalidateQueries({ queryKey: ['resources'] });
      queryClient.invalidateQueries({ queryKey: ['nodes'] });
      queryClient.invalidateQueries({ queryKey: ['node'] });
      queryClient.invalidateQueries({ queryKey: ['workspaces'] });
    },
  });

  const moveOptimistic = useCallback(
    (
      payload: OptimisticMoveTarget,
      options?: { onSuccess?: () => void; onError?: (err: Error) => void }
    ) => {
      mutation.mutate(payload, {
        onSuccess: () => {
          payload.onSuccess?.();
          options?.onSuccess?.();
          defaultOptions?.onSuccess?.();
        },
        onError: (err) => {
          payload.onError?.(err);
          options?.onError?.(err);
          defaultOptions?.onError?.(err);
        },
      });
    },
    [mutation, defaultOptions]
  );

  return {
    moveOptimistic,
    isPending: mutation.isPending,
  };
}
