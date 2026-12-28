import { describe, it, expect, beforeEach } from 'vitest';
import { explorerSelectionStore, type OrderedSelectionItem } from './useExplorerSelectionStore';

describe('useExplorerSelectionStore', () => {
  beforeEach(() => {
    explorerSelectionStore.clearSelection();
  });

  it('starts with empty selection', () => {
    const snap = explorerSelectionStore.getSnapshot();
    expect(snap.selectedResourceIds.size).toBe(0);
    expect(snap.selectedFolderIds.size).toBe(0);
    expect(snap.lastSelectedId).toBeNull();
  });

  it('selects single resource when multi is false', () => {
    explorerSelectionStore.toggleResource('res-1', false);
    let snap = explorerSelectionStore.getSnapshot();
    expect(snap.selectedResourceIds.has('res-1')).toBe(true);
    expect(snap.selectedResourceIds.size).toBe(1);

    // Toggling another resource without multi clears previous selection
    explorerSelectionStore.toggleResource('res-2', false);
    snap = explorerSelectionStore.getSnapshot();
    expect(snap.selectedResourceIds.has('res-1')).toBe(false);
    expect(snap.selectedResourceIds.has('res-2')).toBe(true);
    expect(snap.selectedResourceIds.size).toBe(1);
  });

  it('supports multi-selection for resources and folders simultaneously', () => {
    explorerSelectionStore.toggleResource('res-1', true);
    explorerSelectionStore.toggleResource('res-2', true);
    explorerSelectionStore.toggleFolder('folder-1', true);

    const snap = explorerSelectionStore.getSnapshot();
    expect(snap.selectedResourceIds.has('res-1')).toBe(true);
    expect(snap.selectedResourceIds.has('res-2')).toBe(true);
    expect(snap.selectedFolderIds.has('folder-1')).toBe(true);
    expect(snap.selectedResourceIds.size).toBe(2);
    expect(snap.selectedFolderIds.size).toBe(1);
  });

  it('toggles selection off when clicking an already selected item with multi', () => {
    explorerSelectionStore.toggleResource('res-1', true);
    expect(explorerSelectionStore.getSnapshot().selectedResourceIds.has('res-1')).toBe(true);

    explorerSelectionStore.toggleResource('res-1', true);
    expect(explorerSelectionStore.getSnapshot().selectedResourceIds.has('res-1')).toBe(false);
  });

  it('performs contiguous flat range selection (Shift+Click) across folders and resources', () => {
    const orderedItems: OrderedSelectionItem[] = [
      { id: 'folder-1', type: 'folder' },
      { id: 'folder-2', type: 'folder' },
      { id: 'res-1', type: 'resource' },
      { id: 'res-2', type: 'resource' },
      { id: 'res-3', type: 'resource' },
    ];

    // Select starting item
    explorerSelectionStore.toggleFolder('folder-1', false);

    // Shift + click on res-2
    explorerSelectionStore.selectRange('res-2', 'resource', orderedItems);

    const snap = explorerSelectionStore.getSnapshot();
    expect(snap.selectedFolderIds.has('folder-1')).toBe(true);
    expect(snap.selectedFolderIds.has('folder-2')).toBe(true);
    expect(snap.selectedResourceIds.has('res-1')).toBe(true);
    expect(snap.selectedResourceIds.has('res-2')).toBe(true);
    expect(snap.selectedResourceIds.has('res-3')).toBe(false);
  });

  it('selectAll selects all provided folder and resource IDs', () => {
    explorerSelectionStore.selectAll(['f-1', 'f-2'], ['r-1', 'r-2', 'r-3']);
    const snap = explorerSelectionStore.getSnapshot();
    expect(snap.selectedFolderIds.size).toBe(2);
    expect(snap.selectedResourceIds.size).toBe(3);
  });

  it('clearSelection resets all selection state', () => {
    explorerSelectionStore.selectAll(['f-1'], ['r-1']);
    explorerSelectionStore.clearSelection();
    const snap = explorerSelectionStore.getSnapshot();
    expect(snap.selectedFolderIds.size).toBe(0);
    expect(snap.selectedResourceIds.size).toBe(0);
    expect(snap.lastSelectedId).toBeNull();
  });
});
