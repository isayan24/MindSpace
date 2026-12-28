import { useCallback } from 'react';
import { useMutation, useQueryClient, type QueryClient } from '@tanstack/react-query';
import { useNavigate, useLocation } from '@tanstack/react-router';
import { api, type ResourceItem, type NodeItem } from '../../../lib/api';
import { toastStore } from '../../../components/ui/toast/toastStore';

export interface OptimisticDeleteTarget {
  resourceIds?: string[];
  folderIds?: string[];
  onSuccess?: () => void;
  onError?: (err: Error) => void;
}

export interface UseOptimisticDeleteOptions {
  onSuccess?: () => void;
  onError?: (err: Error) => void;
}

/**
 * Finds all descendant folder IDs for a set of root folder IDs by traversing
 * cached nodes in TanStack Query.
 */
export function getAllDescendantFolderIds(
  initialFolderIds: string[],
  queryClient: QueryClient
): Set<string> {
  const result = new Set<string>(initialFolderIds);
  if (initialFolderIds.length === 0) return result;

  const allNodes: NodeItem[] = [];
  const nodeQueries = queryClient.getQueriesData<NodeItem[] | NodeItem>({ queryKey: ['nodes'] });
  for (const [, data] of nodeQueries) {
    if (Array.isArray(data)) {
      for (const item of data) {
        if (item && typeof item === 'object' && 'id' in item) {
          allNodes.push(item);
        }
      }
    } else if (data && typeof data === 'object' && 'id' in data) {
      allNodes.push(data);
    }
  }

  const singleNodeQueries = queryClient.getQueriesData<NodeItem>({ queryKey: ['node'] });
  for (const [, data] of singleNodeQueries) {
    if (data && typeof data === 'object' && 'id' in data) {
      allNodes.push(data);
    }
  }

  let added = true;
  while (added) {
    added = false;
    for (const node of allNodes) {
      if (node.parentNodeId && result.has(node.parentNodeId) && !result.has(node.id)) {
        result.add(node.id);
        added = true;
      }
    }
  }

  return result;
}

export function useOptimisticDelete(defaultOptions?: UseOptimisticDeleteOptions) {
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const location = useLocation();

  const mutation = useMutation({
    mutationFn: async (target: OptimisticDeleteTarget) => {
      const resIds = target.resourceIds || [];
      const fldIds = target.folderIds || [];

      if (resIds.length === 0 && fldIds.length === 0) {
        return { success: true };
      }

      if (resIds.length === 1 && fldIds.length === 0) {
        return api.resources.delete(resIds[0]);
      } else if (fldIds.length === 1 && resIds.length === 0) {
        return api.nodes.delete(fldIds[0]);
      } else {
        return api.batch.delete({ resourceIds: resIds, folderIds: fldIds });
      }
    },
    onMutate: async (target: OptimisticDeleteTarget) => {
      const targetResourceIds = new Set(target.resourceIds || []);
      const initialFolderIds = target.folderIds || [];

      // 1. Cancel in-flight queries
      await queryClient.cancelQueries({ queryKey: ['resources'] });
      await queryClient.cancelQueries({ queryKey: ['nodes'] });
      await queryClient.cancelQueries({ queryKey: ['node'] });

      // 2. Snapshot current caches for rollback
      const previousResources = queryClient.getQueriesData<ResourceItem[]>({ queryKey: ['resources'] });
      const previousNodes = queryClient.getQueriesData<NodeItem[]>({ queryKey: ['nodes'] });
      const previousSingleNodes = queryClient.getQueriesData<NodeItem>({ queryKey: ['node'] });

      // 3. Compute all descendant folder IDs recursively
      const allTargetFolderIds = getAllDescendantFolderIds(initialFolderIds, queryClient);

      // Build node parent mapping to assist with safe navigation redirects
      const nodeParentMap = new Map<string, string | null>();
      for (const [, data] of previousNodes) {
        if (Array.isArray(data)) {
          for (const item of data) {
            nodeParentMap.set(item.id, item.parentNodeId ?? null);
          }
        }
      }
      for (const [, item] of previousSingleNodes) {
        if (item && item.id) {
          nodeParentMap.set(item.id, item.parentNodeId ?? null);
        }
      }

      // 4. Optimistically evict resources across all matching query keys (0ms)
      queryClient.setQueriesData<ResourceItem[]>({ queryKey: ['resources'] }, (old) => {
        if (!old || !Array.isArray(old)) return old;
        return old.filter(
          (r) =>
            !targetResourceIds.has(r.id) &&
            (!r.parentNodeId || !allTargetFolderIds.has(r.parentNodeId))
        );
      });

      // 5. Optimistically evict folder nodes across all matching query keys (0ms)
      queryClient.setQueriesData<NodeItem[]>({ queryKey: ['nodes'] }, (old) => {
        if (!old || !Array.isArray(old)) return old;
        return old.filter((n) => !allTargetFolderIds.has(n.id));
      });

      // Also clean up any cached individual node queries for deleted folders
      for (const fId of allTargetFolderIds) {
        queryClient.removeQueries({ queryKey: ['node', fId] });
      }

      // 6. Tear down Electron browser webviews for deleted resources immediately
      if (typeof window !== 'undefined' && window.mindSpaceDesktop?.browser?.destroyView) {
        for (const resId of targetResourceIds) {
          window.mindSpaceDesktop.browser.destroyView(resId).catch(() => {});
        }
      }

      // 7. Check if current active preview or search param is deleting -> clear preview
      try {
        const search = (location.search as Record<string, unknown>) || {};
        if (typeof search.preview === 'string' && targetResourceIds.has(search.preview)) {
          navigate({
            search: (prev: Record<string, unknown>) => {
              const next = { ...prev };
              delete next.preview;
              return next;
            },
            replace: true,
          } as any);
        }
      } catch {
        // Safe fallback if router search context is not ready
      }

      // 8. Check if current route is inside a deleted folder -> redirect up to parent/workspace
      try {
        const match = location.pathname.match(/\/workspaces\/([^/]+)\/nodes\/([^/]+)/);
        if (match) {
          const [, currentWorkspaceId, currentNodeId] = match;
          if (allTargetFolderIds.has(currentNodeId)) {
            const parentNodeId = nodeParentMap.get(currentNodeId);
            if (parentNodeId && !allTargetFolderIds.has(parentNodeId)) {
              navigate({
                to: '/workspaces/$workspaceId/nodes/$nodeId',
                params: { workspaceId: currentWorkspaceId, nodeId: parentNodeId },
                replace: true,
              } as any);
            } else {
              navigate({
                to: '/workspaces/$workspaceId',
                params: { workspaceId: currentWorkspaceId },
                replace: true,
              } as any);
            }
          }
        }
      } catch {
        // Safe fallback
      }

      return {
        previousResources,
        previousNodes,
        previousSingleNodes,
      };
    },
    onError: (err: Error, _target, context) => {
      // Automatic rollback of query caches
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
      if (context?.previousSingleNodes) {
        for (const [key, data] of context.previousSingleNodes) {
          queryClient.setQueryData(key, data);
        }
      }

      // Floating non-blocking error toast notification
      toastStore.addToast({
        type: 'error',
        title: 'Deletion failed',
        message: err.message || 'Items could not be deleted and have been restored.',
      });
    },
    onSettled: () => {
      // Silently sync with server/database
      queryClient.invalidateQueries({ queryKey: ['resources'] });
      queryClient.invalidateQueries({ queryKey: ['nodes'] });
      queryClient.invalidateQueries({ queryKey: ['node'] });
      queryClient.invalidateQueries({ queryKey: ['workspaces'] });
    },
  });

  const deleteOptimistic = useCallback(
    (
      target: OptimisticDeleteTarget,
      options?: { onSuccess?: () => void; onError?: (err: Error) => void }
    ) => {
      mutation.mutate(target, {
        onSuccess: () => {
          target.onSuccess?.();
          options?.onSuccess?.();
          defaultOptions?.onSuccess?.();
        },
        onError: (err) => {
          target.onError?.(err);
          options?.onError?.(err);
          defaultOptions?.onError?.(err);
        },
      });
    },
    [mutation, defaultOptions]
  );

  return {
    deleteOptimistic,
    isPending: mutation.isPending,
  };
}
