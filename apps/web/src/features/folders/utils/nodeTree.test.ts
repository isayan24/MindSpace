import { describe, it, expect } from 'vitest';
import { getSelfAndDescendantIds, buildIndentedNodeOptions } from './nodeTree';

describe('getSelfAndDescendantIds', () => {
  const tree = [
    { id: 'root-a', parentNodeId: null },
    { id: 'child-a1', parentNodeId: 'root-a' },
    { id: 'grandchild-a1', parentNodeId: 'child-a1' },
    { id: 'root-b', parentNodeId: null },
    { id: 'child-b1', parentNodeId: 'root-b' },
  ];

  it('returns self and all nested descendants', () => {
    const excluded = getSelfAndDescendantIds(tree, ['root-a']);
    expect(Array.from(excluded).sort()).toEqual(['child-a1', 'grandchild-a1', 'root-a']);
  });

  it('handles multiple roots', () => {
    const excluded = getSelfAndDescendantIds(tree, ['child-a1', 'root-b']);
    expect(Array.from(excluded).sort()).toEqual(['child-a1', 'child-b1', 'grandchild-a1', 'root-b']);
  });

  it('terminates cleanly on cyclic input', () => {
    const cyclic = [
      { id: 'x', parentNodeId: 'y' },
      { id: 'y', parentNodeId: 'x' },
      { id: 'z', parentNodeId: 'y' },
    ];
    const excluded = getSelfAndDescendantIds(cyclic, ['x']);
    expect(Array.from(excluded).sort()).toEqual(['x', 'y', 'z']);
  });
});

describe('buildIndentedNodeOptions', () => {
  it('orders nodes depth-first with depth and pathLabel and excludes subtrees', () => {
    const nodes = [
      { id: 'a', parentNodeId: null, name: 'Work' },
      { id: 'b', parentNodeId: 'a', name: 'Notes' },
      { id: 'c', parentNodeId: 'b', name: '2025' },
      { id: 'd', parentNodeId: null, name: 'Personal' },
      { id: 'e', parentNodeId: 'd', name: 'Notes' },
    ];

    const options = buildIndentedNodeOptions(nodes, new Set(['b', 'c']));
    expect(options.map((o) => ({ id: o.node.id, depth: o.depth, pathLabel: o.pathLabel }))).toEqual([
      { id: 'a', depth: 0, pathLabel: 'Work' },
      { id: 'd', depth: 0, pathLabel: 'Personal' },
      { id: 'e', depth: 1, pathLabel: 'Personal / Notes' },
    ]);
  });
});
