import { useSyncExternalStore } from 'react';

export interface ExplorerSelectionState {
  selectedResourceIds: Set<string>;
  selectedFolderIds: Set<string>;
  lastSelectedId: string | null;
  lastSelectedType: 'resource' | 'folder' | null;
}

export interface OrderedSelectionItem {
  id: string;
  type: 'resource' | 'folder';
}

type Listener = () => void;

class ExplorerSelectionStore {
  private selectedResourceIds = new Set<string>();
  private selectedFolderIds = new Set<string>();
  private lastSelectedId: string | null = null;
  private lastSelectedType: 'resource' | 'folder' | null = null;
  private listeners = new Set<Listener>();

  private snapshot: ExplorerSelectionState = {
    selectedResourceIds: new Set(),
    selectedFolderIds: new Set(),
    lastSelectedId: null,
    lastSelectedType: null,
  };

  private notify() {
    this.snapshot = {
      selectedResourceIds: new Set(this.selectedResourceIds),
      selectedFolderIds: new Set(this.selectedFolderIds),
      lastSelectedId: this.lastSelectedId,
      lastSelectedType: this.lastSelectedType,
    };
    this.listeners.forEach((listener) => listener());
  }

  public subscribe = (listener: Listener): (() => void) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };

  public getSnapshot = (): ExplorerSelectionState => {
    return this.snapshot;
  };

  public isResourceSelected = (id: string): boolean => {
    return this.selectedResourceIds.has(id);
  };

  public isFolderSelected = (id: string): boolean => {
    return this.selectedFolderIds.has(id);
  };

  public toggleResource = (id: string, multi = false) => {
    if (!multi) {
      this.selectedFolderIds.clear();
      this.selectedResourceIds.clear();
      this.selectedResourceIds.add(id);
    } else {
      if (this.selectedResourceIds.has(id)) {
        this.selectedResourceIds.delete(id);
      } else {
        this.selectedResourceIds.add(id);
      }
    }
    this.lastSelectedId = id;
    this.lastSelectedType = 'resource';
    this.notify();
  };

  public toggleFolder = (id: string, multi = false) => {
    if (!multi) {
      this.selectedFolderIds.clear();
      this.selectedResourceIds.clear();
      this.selectedFolderIds.add(id);
    } else {
      if (this.selectedFolderIds.has(id)) {
        this.selectedFolderIds.delete(id);
      } else {
        this.selectedFolderIds.add(id);
      }
    }
    this.lastSelectedId = id;
    this.lastSelectedType = 'folder';
    this.notify();
  };

  public selectRange = (
    targetId: string,
    targetType: 'resource' | 'folder',
    orderedItems: OrderedSelectionItem[]
  ) => {
    if (!this.lastSelectedId || orderedItems.length === 0) {
      if (targetType === 'resource') {
        this.toggleResource(targetId, true);
      } else {
        this.toggleFolder(targetId, true);
      }
      return;
    }

    const lastIdx = orderedItems.findIndex((item) => item.id === this.lastSelectedId);
    const targetIdx = orderedItems.findIndex((item) => item.id === targetId);

    if (lastIdx === -1 || targetIdx === -1) {
      if (targetType === 'resource') {
        this.toggleResource(targetId, true);
      } else {
        this.toggleFolder(targetId, true);
      }
      return;
    }

    const start = Math.min(lastIdx, targetIdx);
    const end = Math.max(lastIdx, targetIdx);

    for (let i = start; i <= end; i++) {
      const item = orderedItems[i];
      if (item.type === 'resource') {
        this.selectedResourceIds.add(item.id);
      } else {
        this.selectedFolderIds.add(item.id);
      }
    }

    this.lastSelectedId = targetId;
    this.lastSelectedType = targetType;
    this.notify();
  };

  public selectAll = (folderIds: string[], resourceIds: string[]) => {
    this.selectedFolderIds = new Set(folderIds);
    this.selectedResourceIds = new Set(resourceIds);
    this.lastSelectedId = null;
    this.lastSelectedType = null;
    this.notify();
  };

  public clearSelection = () => {
    if (this.selectedResourceIds.size === 0 && this.selectedFolderIds.size === 0) {
      return;
    }
    this.selectedResourceIds.clear();
    this.selectedFolderIds.clear();
    this.lastSelectedId = null;
    this.lastSelectedType = null;
    this.notify();
  };
}

export const explorerSelectionStore = new ExplorerSelectionStore();

export function useExplorerSelection() {
  const state = useSyncExternalStore(
    explorerSelectionStore.subscribe,
    explorerSelectionStore.getSnapshot,
    explorerSelectionStore.getSnapshot
  );

  const totalCount = state.selectedResourceIds.size + state.selectedFolderIds.size;
  const hasSelection = totalCount > 0;

  return {
    ...state,
    totalCount,
    hasSelection,
    isResourceSelected: (id: string) => state.selectedResourceIds.has(id),
    isFolderSelected: (id: string) => state.selectedFolderIds.has(id),
    toggleResource: explorerSelectionStore.toggleResource,
    toggleFolder: explorerSelectionStore.toggleFolder,
    selectRange: explorerSelectionStore.selectRange,
    selectAll: explorerSelectionStore.selectAll,
    clearSelection: explorerSelectionStore.clearSelection,
  };
}
