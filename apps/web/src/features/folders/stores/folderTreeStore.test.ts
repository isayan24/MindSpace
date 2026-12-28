import { describe, it, expect, beforeEach, vi } from 'vitest';
import { folderTreeStore } from './folderTreeStore';

if (typeof globalThis.localStorage === 'undefined') {
  const store = new Map<string, string>();
  globalThis.localStorage = {
    getItem: (key: string) => store.get(key) ?? null,
    setItem: (key: string, value: string) => store.set(key, String(value)),
    removeItem: (key: string) => store.delete(key),
    clear: () => store.clear(),
    key: (index: number) => Array.from(store.keys())[index] ?? null,
    get length() {
      return store.size;
    },
  } as Storage;
}

describe('folderTreeStore', () => {
  beforeEach(() => {
    localStorage.clear();
    folderTreeStore.clearAll();
  });

  it('scopes expansion state by workspace', () => {
    folderTreeStore.expand('ws-1', 'folder-A', 'canvas');
    expect(folderTreeStore.isExpanded('ws-1', 'folder-A', 'canvas')).toBe(true);
    expect(folderTreeStore.isExpanded('ws-2', 'folder-A', 'canvas')).toBe(false);
  });

  it('toggles expansion state', () => {
    folderTreeStore.toggle('ws-1', 'folder-B', undefined, 'canvas');
    expect(folderTreeStore.isExpanded('ws-1', 'folder-B', 'canvas')).toBe(true);

    folderTreeStore.toggle('ws-1', 'folder-B', undefined, 'canvas');
    expect(folderTreeStore.isExpanded('ws-1', 'folder-B', 'canvas')).toBe(false);
  });

  it('prunes descendant folders when collapsing a parent container', () => {
    // Open parent and children
    folderTreeStore.expand('ws-1', 'parent-1', 'canvas');
    folderTreeStore.expand('ws-1', 'child-1', 'canvas');
    folderTreeStore.expand('ws-1', 'grandchild-1', 'canvas');

    expect(folderTreeStore.isExpanded('ws-1', 'parent-1', 'canvas')).toBe(true);
    expect(folderTreeStore.isExpanded('ws-1', 'child-1', 'canvas')).toBe(true);
    expect(folderTreeStore.isExpanded('ws-1', 'grandchild-1', 'canvas')).toBe(true);

    // Collapse parent with descendants list
    folderTreeStore.collapse('ws-1', 'parent-1', ['child-1', 'grandchild-1'], 'canvas');

    expect(folderTreeStore.isExpanded('ws-1', 'parent-1', 'canvas')).toBe(false);
    expect(folderTreeStore.isExpanded('ws-1', 'child-1', 'canvas')).toBe(false);
    expect(folderTreeStore.isExpanded('ws-1', 'grandchild-1', 'canvas')).toBe(false);
  });

  it('persists and restores state from localStorage', () => {
    const key = 'mindspace:expanded_folders:canvas:ws-xyz';
    localStorage.setItem(key, JSON.stringify(['saved-folder-1', 'saved-folder-2']));

    expect(folderTreeStore.isExpanded('ws-xyz', 'saved-folder-1', 'canvas')).toBe(true);
    expect(folderTreeStore.isExpanded('ws-xyz', 'saved-folder-2', 'canvas')).toBe(true);
    expect(folderTreeStore.isExpanded('ws-xyz', 'other-folder', 'canvas')).toBe(false);

    folderTreeStore.collapse('ws-xyz', 'saved-folder-1', undefined, 'canvas');
    const stored = JSON.parse(localStorage.getItem(key) || '[]');
    expect(stored).toEqual(['saved-folder-2']);
  });

  it('notifies subscribers on state changes', () => {
    const listener = vi.fn();
    const unsubscribe = folderTreeStore.subscribe(listener);

    folderTreeStore.expand('ws-live', 'folder-x', 'canvas');
    expect(listener).toHaveBeenCalledTimes(1);

    folderTreeStore.collapse('ws-live', 'folder-x', undefined, 'canvas');
    expect(listener).toHaveBeenCalledTimes(2);

    unsubscribe();
    folderTreeStore.expand('ws-live', 'folder-y', 'canvas');
    expect(listener).toHaveBeenCalledTimes(2);
  });

  it('returns referentially stable Set instances across multiple getExpandedIds calls when unchanged', () => {
    const set1 = folderTreeStore.getExpandedIds(undefined, 'sidebar');
    const set2 = folderTreeStore.getExpandedIds(undefined, 'sidebar');
    const set3 = folderTreeStore.getExpandedIds(null, 'sidebar');
    expect(set1).toBe(set2);
    expect(set2).toBe(set3);

    const wsSet1 = folderTreeStore.getExpandedIds('ws-stable', 'canvas');
    const wsSet2 = folderTreeStore.getExpandedIds('ws-stable', 'canvas');
    expect(wsSet1).toBe(wsSet2);
  });
});

