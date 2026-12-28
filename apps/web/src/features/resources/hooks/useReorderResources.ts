import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api, type ResourceItem } from '../../../lib/api';
import { batchReorder } from '../../../lib/fractional-index';

interface ReorderVariables {
  resourceId: string;
  sortOrder: number;
  rebalance?: Array<{ id: string; sortOrder: number }>;
  reorderedResources: ResourceItem[];
}

interface MutationContext {
  previousData: ResourceItem[] | undefined;
  queryKey: (string | null)[];
}

export function useReorderResources(workspaceId: string, parentNodeId?: string | null) {
  const queryClient = useQueryClient();
  const queryKey = ['resources', workspaceId, parentNodeId ?? null];

  const mutation = useMutation<ResourceItem, Error, ReorderVariables, MutationContext>({
    mutationFn: ({ resourceId, sortOrder, rebalance }) =>
      api.resources.reorder(resourceId, { sortOrder, rebalance }),

    onMutate: ({ reorderedResources }) => {
      // 1. Cancel any outgoing refetches in background (do not await, to ensure synchronous UI update)
      queryClient.cancelQueries({ queryKey });

      // 2. Snapshot previous value
      const previousData = queryClient.getQueryData<ResourceItem[]>(queryKey);

      // 3. Optimistically update the cache synchronously (0ms instant visual update)
      queryClient.setQueryData<ResourceItem[]>(queryKey, reorderedResources);

      return { previousData, queryKey };
    },

    onError: (_err, _variables, context) => {
      // Roll back to previous snapshot if mutation fails
      if (context?.previousData) {
        queryClient.setQueryData(context.queryKey, context.previousData);
      }
    },
  });

  function reorder(
    dragged: string | string[],
    targetId: string,
    positionOrResources: 'before' | 'after' | ResourceItem[],
    resourcesList?: ResourceItem[]
  ): ResourceItem[] | undefined {
    let draggedIds: string[];
    let position: 'before' | 'after';
    let currentResources: ResourceItem[];

    if (Array.isArray(dragged)) {
      draggedIds = dragged;
      position = positionOrResources as 'before' | 'after';
      currentResources = resourcesList ?? [];
    } else if (typeof positionOrResources === 'string') {
      draggedIds = [dragged];
      position = positionOrResources;
      currentResources = resourcesList ?? [];
    } else {
      // Legacy 3-arg call: (activeId: string, overId: string, currentResources: ResourceItem[])
      draggedIds = [dragged];
      currentResources = positionOrResources as ResourceItem[];
      const oldIdx = currentResources.findIndex((r) => r.id === dragged);
      const newIdx = currentResources.findIndex((r) => r.id === targetId);
      position = oldIdx < newIdx ? 'after' : 'before';
    }

    const result = batchReorder(currentResources, draggedIds, targetId, position);
    if (!result) return undefined;

    const { reordered, rebalance } = result;

    // Synchronously update query cache
    queryClient.setQueryData<ResourceItem[]>(queryKey, reordered);

    const primaryId = draggedIds[0];
    const primarySortOrder = Number(reordered.find((r) => r.id === primaryId)?.sortOrder) || 10;

    mutation.mutate({
      resourceId: primaryId,
      sortOrder: primarySortOrder,
      rebalance,
      reorderedResources: reordered,
    });

    return reordered;
  }

  return {
    reorder,
    isReordering: mutation.isPending,
  };
}
