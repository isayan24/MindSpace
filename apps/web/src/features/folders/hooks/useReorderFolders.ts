import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api, type NodeItem, type NodeDetailItem } from '../../../lib/api';
import { batchReorder } from '../../../lib/fractional-index';

interface ReorderVariables {
  nodeId: string;
  sortOrder: number;
  rebalance?: Array<{ id: string; sortOrder: number }>;
  reorderedFolders: NodeItem[];
}

interface MutationContext {
  previousData: unknown;
  previousNodesList: unknown;
  queryKey: (string | null)[];
  nodesListKey: (string | null)[] | null;
}

export function useReorderFolders(workspaceId: string, parentNodeId?: string | null) {
  const queryClient = useQueryClient();
  const queryKey = parentNodeId ? ['node', parentNodeId] : ['nodes', workspaceId];
  const nodesListKey = parentNodeId ? ['nodes', workspaceId, parentNodeId] : null;

  const mutation = useMutation<NodeItem, Error, ReorderVariables, MutationContext>({
    mutationFn: ({ nodeId, sortOrder, rebalance }) =>
      api.nodes.reorder(nodeId, { sortOrder, rebalance }),

    onMutate: ({ reorderedFolders }) => {
      // 1. Cancel any outgoing refetches in background (do not await, to ensure synchronous UI update)
      queryClient.cancelQueries({ queryKey });
      if (nodesListKey) {
        queryClient.cancelQueries({ queryKey: nodesListKey });
      }

      // 2. Snapshot previous values BEFORE modifying cache so rollback restores true original order
      const previousData = queryClient.getQueryData(queryKey);
      const previousNodesList = nodesListKey ? queryClient.getQueryData(nodesListKey) : undefined;

      // 3. Optimistically update the cache synchronously (0ms instant visual update)
      if (parentNodeId) {
        queryClient.setQueryData<NodeDetailItem>(queryKey, (old) => {
          if (!old) return old as unknown as NodeDetailItem;
          return {
            ...old,
            children: reorderedFolders,
          };
        });
        if (nodesListKey) {
          queryClient.setQueryData<NodeItem[]>(nodesListKey, (old) =>
            old ? reorderedFolders : old
          );
        }
      } else {
        queryClient.setQueryData<NodeItem[]>(queryKey, reorderedFolders);
      }

      return { previousData, previousNodesList, queryKey, nodesListKey };
    },

    onError: (_err, _variables, context) => {
      // Roll back to previous snapshots if mutation fails
      if (context?.previousData !== undefined) {
        queryClient.setQueryData(context.queryKey, context.previousData);
      }
      if (context?.nodesListKey && context.previousNodesList !== undefined) {
        queryClient.setQueryData(context.nodesListKey, context.previousNodesList);
      }
    },
  });

  function reorder(
    dragged: string | string[],
    targetId: string,
    positionOrFolders: 'before' | 'after' | NodeItem[],
    foldersList?: NodeItem[]
  ): NodeItem[] | undefined {
    let draggedIds: string[];
    let position: 'before' | 'after';
    let currentFolders: NodeItem[];

    if (Array.isArray(dragged)) {
      draggedIds = dragged;
      position = positionOrFolders as 'before' | 'after';
      currentFolders = foldersList ?? [];
    } else if (typeof positionOrFolders === 'string') {
      draggedIds = [dragged];
      position = positionOrFolders;
      currentFolders = foldersList ?? [];
    } else {
      // Legacy 3-arg call: (activeId: string, overId: string, currentFolders: NodeItem[])
      draggedIds = [dragged];
      currentFolders = positionOrFolders as NodeItem[];
      const oldIdx = currentFolders.findIndex((f) => f.id === dragged);
      const newIdx = currentFolders.findIndex((f) => f.id === targetId);
      position = oldIdx < newIdx ? 'after' : 'before';
    }

    const result = batchReorder(currentFolders, draggedIds, targetId, position);
    if (!result) return undefined;

    const { reordered, rebalance } = result;

    const primaryId = draggedIds[0];
    const primarySortOrder = Number(reordered.find((f) => f.id === primaryId)?.sortOrder) || 10;

    mutation.mutate({
      nodeId: primaryId,
      sortOrder: primarySortOrder,
      rebalance,
      reorderedFolders: reordered,
    });

    return reordered;
  }

  return {
    reorder,
    isReordering: mutation.isPending,
  };
}
