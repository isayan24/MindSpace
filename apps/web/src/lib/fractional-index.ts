export interface ReorderResult {
  newSortOrder: number;
  rebalanceItems?: Array<{ id: string; sortOrder: number }>;
}

export interface BatchReorderResult<T> {
  reordered: T[];
  rebalance: Array<{ id: string; sortOrder: number }>;
}

/**
 * Moves multiple items (preserving their relative order) to before or after a target item.
 * Assigns deterministic spaced integer sort orders: 10, 20, 30, 40...
 */
export function batchReorder<T extends { id: string; sortOrder?: number | string }>(
  items: T[],
  movedIds: string[],
  targetId: string,
  position: 'before' | 'after',
): BatchReorderResult<T> | null {
  if (!items || items.length === 0 || !movedIds || movedIds.length === 0) return null;
  // If target is one of the moved items, nothing to do
  if (movedIds.includes(targetId)) return null;

  const movedItems = items.filter((it) => movedIds.includes(it.id));
  if (movedItems.length === 0) return null;

  const remaining = items.filter((it) => !movedIds.includes(it.id));
  const targetIndex = remaining.findIndex((it) => it.id === targetId);
  if (targetIndex === -1) return null;

  const insertIndex = position === 'before' ? targetIndex : targetIndex + 1;
  const rawReordered = [
    ...remaining.slice(0, insertIndex),
    ...movedItems,
    ...remaining.slice(insertIndex),
  ];

  const rebalance = rawReordered.map((item, idx) => ({
    id: item.id,
    sortOrder: (idx + 1) * 10,
  }));

  const reordered = rawReordered.map((item, idx) => ({
    ...item,
    sortOrder: (idx + 1) * 10,
  }));

  return { reordered, rebalance };
}

/**
 * Moves an element in an array from oldIndex to newIndex without mutating original.
 */
export function arrayMove<T>(array: T[], from: number, to: number): T[] {
  const newArray = array.slice();
  const [item] = newArray.splice(from, 1);
  newArray.splice(to, 0, item);
  return newArray;
}

/**
 * Calculates a new fractional sort order for an item moved to newIndex.
 * If sort order precision collapses or items share identical orders,
 * triggers an atomic rebalance across all sibling items.
 */
export function calculateNewSortOrder<T extends { id: string; sortOrder: number | string }>(
  items: T[],
  oldIndex: number,
  newIndex: number,
): ReorderResult {
  if (
    items.length <= 1 ||
    oldIndex === newIndex ||
    oldIndex < 0 ||
    oldIndex >= items.length ||
    newIndex < 0 ||
    newIndex >= items.length
  ) {
    const existing = items[oldIndex] ? Number(items[oldIndex].sortOrder) : 10;
    return { newSortOrder: Number.isFinite(existing) ? existing : 10 };
  }

  const reordered = arrayMove(items, oldIndex, newIndex);

  // Check if current items need a rebalance:
  // e.g. initial states where items have identical/zero/non-finite sortOrder
  const hasInvalidOrNonIncreasingOrders =
    items.every((it) => Number(it.sortOrder) === 0) ||
    items.some(
      (it, idx) =>
        !Number.isFinite(Number(it.sortOrder)) ||
        (idx > 0 && Number(it.sortOrder) <= Number(items[idx - 1].sortOrder)),
    );

  if (hasInvalidOrNonIncreasingOrders) {
    const rebalanceItems = reordered.map((item, idx) => ({
      id: item.id,
      sortOrder: (idx + 1) * 10,
    }));
    const newSortOrder = (newIndex + 1) * 10;
    return { newSortOrder, rebalanceItems };
  }

  // Determine prev and next items around newIndex in the reordered array
  const prevItem = newIndex > 0 ? reordered[newIndex - 1] : null;
  const nextItem = newIndex < reordered.length - 1 ? reordered[newIndex + 1] : null;

  let newSortOrder: number;

  if (!prevItem && nextItem) {
    // Moved to the very beginning
    const nextOrder = Number(nextItem.sortOrder);
    newSortOrder = Number((nextOrder - 10).toFixed(6));
  } else if (prevItem && !nextItem) {
    // Moved to the very end
    const prevOrder = Number(prevItem.sortOrder);
    newSortOrder = Number((prevOrder + 10).toFixed(6));
  } else if (prevItem && nextItem) {
    // Moved between two items
    const prevOrder = Number(prevItem.sortOrder);
    const nextOrder = Number(nextItem.sortOrder);

    // If gap between prev and next is too small (< 0.0001) or invalid, rebalance
    if (nextOrder <= prevOrder || Math.abs(nextOrder - prevOrder) < 0.0001) {
      const rebalanceItems = reordered.map((item, idx) => ({
        id: item.id,
        sortOrder: (idx + 1) * 10,
      }));
      return {
        newSortOrder: (newIndex + 1) * 10,
        rebalanceItems,
      };
    }

    const mid = (prevOrder + nextOrder) / 2;
    newSortOrder = Number(mid.toFixed(6));

    if (newSortOrder === prevOrder || newSortOrder === nextOrder) {
      const rebalanceItems = reordered.map((item, idx) => ({
        id: item.id,
        sortOrder: (idx + 1) * 10,
      }));
      return {
        newSortOrder: (newIndex + 1) * 10,
        rebalanceItems,
      };
    }
  } else {
    newSortOrder = 10;
  }

  return { newSortOrder };
}
