import type { NodeItem } from '../../../lib/api';

/**
 * Returns a Set containing all IDs in `rootIds` plus all of their descendants in `nodes`.
 * Runs in O(N) time using an adjacency map and guards against existing cycles in input data.
 */
export function getSelfAndDescendantIds(
  nodes: readonly Pick<NodeItem, 'id' | 'parentNodeId'>[],
  rootIds: Iterable<string>,
): Set<string> {
  const childrenByParent = new Map<string, string[]>();
  for (const node of nodes) {
    if (!node.parentNodeId) continue;
    const list = childrenByParent.get(node.parentNodeId);
    if (list) {
      list.push(node.id);
    } else {
      childrenByParent.set(node.parentNodeId, [node.id]);
    }
  }

  const excluded = new Set<string>();
  const stack: string[] = [];

  for (const id of rootIds) {
    if (!excluded.has(id)) {
      excluded.add(id);
      stack.push(id);
    }
  }

  while (stack.length > 0) {
    const currentId = stack.pop()!;
    const children = childrenByParent.get(currentId);
    if (!children) continue;
    for (const childId of children) {
      if (!excluded.has(childId)) {
        excluded.add(childId);
        stack.push(childId);
      }
    }
  }

  return excluded;
}

export interface IndentedNodeOption<T extends Pick<NodeItem, 'id' | 'parentNodeId' | 'name'>> {
  node: T;
  depth: number;
  pathLabel: string;
}

/**
 * Flattens a node list into depth-first tree order with indentation depth and full path labels
 * so identically-named nested folders are distinguishable in dropdowns/pickers.
 */
export function buildIndentedNodeOptions<T extends Pick<NodeItem, 'id' | 'parentNodeId' | 'name'>>(
  nodes: readonly T[],
  excludedIds?: ReadonlySet<string>,
): IndentedNodeOption<T>[] {
  const nodeById = new Map<string, T>();
  const childrenByParent = new Map<string | null, T[]>();

  for (const node of nodes) {
    nodeById.set(node.id, node);
  }

  for (const node of nodes) {
    const parentKey = node.parentNodeId && nodeById.has(node.parentNodeId) ? node.parentNodeId : null;
    const list = childrenByParent.get(parentKey);
    if (list) {
      list.push(node);
    } else {
      childrenByParent.set(parentKey, [node]);
    }
  }

  const result: IndentedNodeOption<T>[] = [];
  const visited = new Set<string>();
  const pathParts: string[] = [];

  const visit = (parentId: string | null, depth: number) => {
    const children = childrenByParent.get(parentId);
    if (!children) return;
    for (const child of children) {
      if (visited.has(child.id)) continue;
      visited.add(child.id);
      if (excludedIds?.has(child.id)) continue;
      pathParts.push(child.name);
      result.push({
        node: child,
        depth,
        pathLabel: pathParts.join(' / '),
      });
      visit(child.id, depth + 1);
      pathParts.pop();
    }
  };

  visit(null, 0);

  // Guard against pre-existing parent cycles: emit any remaining unvisited nodes as roots
  for (const node of nodes) {
    if (visited.has(node.id) || excludedIds?.has(node.id)) continue;
    visited.add(node.id);
    pathParts.push(node.name);
    result.push({
      node,
      depth: 0,
      pathLabel: pathParts.join(' / '),
    });
    visit(node.id, 1);
    pathParts.pop();
  }

  return result;
}
