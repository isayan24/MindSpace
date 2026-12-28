import { readStorageWithLegacy } from '../../../lib/storage';

export type FolderTreeScope = 'sidebar' | 'canvas';

type Listener = () => void;

class FolderTreeStore {
  private cache = new Map<string, Set<string>>();
  private listeners = new Set<Listener>();

  private getStorageKey(scope: FolderTreeScope, workspaceId: string): string {
    return `mindspace:expanded_folders:${scope}:${workspaceId}`;
  }

  private getLegacyStorageKey(scope: FolderTreeScope, workspaceId: string): string {
    return `secondbrain:expanded_folders:${scope}:${workspaceId}`;
  }

  private getStorage(): Storage | null {
    if (typeof window !== 'undefined' && window.localStorage) {
      return window.localStorage;
    }
    if (typeof globalThis !== 'undefined' && (globalThis as any).localStorage) {
      return (globalThis as any).localStorage;
    }
    return null;
  }

  private load(workspaceId: string, scope: FolderTreeScope): Set<string> {
    const cacheKey = `${scope}:${workspaceId}`;
    if (this.cache.has(cacheKey)) {
      return this.cache.get(cacheKey)!;
    }

    let set = new Set<string>();
    const storage = this.getStorage();
    if (storage) {
      try {
        const raw = readStorageWithLegacy(
          this.getStorageKey(scope, workspaceId),
          this.getLegacyStorageKey(scope, workspaceId)
        );
        if (raw) {
          const parsed = JSON.parse(raw);
          if (Array.isArray(parsed)) {
            set = new Set<string>(parsed);
          }
        }
      } catch {
        // Ignore read errors
      }
    }

    this.cache.set(cacheKey, set);
    return set;
  }

  private persist(workspaceId: string, scope: FolderTreeScope, set: Set<string>): void {
    const cacheKey = `${scope}:${workspaceId}`;
    this.cache.set(cacheKey, set);

    const storage = this.getStorage();
    if (storage) {
      try {
        storage.setItem(
          this.getStorageKey(scope, workspaceId),
          JSON.stringify(Array.from(set))
        );
      } catch {
        // Ignore write errors
      }
    }

    this.notify();
  }

  private notify(): void {
    for (const listener of this.listeners) {
      try {
        listener();
      } catch (err) {
        console.error('[folderTreeStore] listener error:', err);
      }
    }
  }

  public subscribe(listener: Listener): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  public static readonly EMPTY_SET = Object.freeze(new Set<string>());

  public getExpandedIds(workspaceId?: string | null, scope: FolderTreeScope = 'sidebar'): Set<string> {
    const effectiveWsId = workspaceId || 'global';
    return this.load(effectiveWsId, scope);
  }

  public isExpanded(
    workspaceId?: string | null,
    folderId?: string | null,
    scope: FolderTreeScope = 'sidebar'
  ): boolean {
    if (!folderId) return false;
    const effectiveWsId = workspaceId || 'global';
    const current = this.load(effectiveWsId, scope);
    return current.has(folderId);
  }

  public expand(
    workspaceId?: string | null,
    folderId?: string | null,
    scope: FolderTreeScope = 'sidebar'
  ): void {
    if (!folderId) return;
    const effectiveWsId = workspaceId || 'global';
    const current = new Set(this.load(effectiveWsId, scope));
    if (current.has(folderId)) return;
    current.add(folderId);
    this.persist(effectiveWsId, scope, current);
  }

  public collapse(
    workspaceId?: string | null,
    folderId?: string | null,
    descendantIds?: string[],
    scope: FolderTreeScope = 'sidebar'
  ): void {
    if (!folderId) return;
    const effectiveWsId = workspaceId || 'global';
    const current = new Set(this.load(effectiveWsId, scope));
    if (!current.has(folderId) && (!descendantIds || descendantIds.length === 0)) {
      return;
    }

    current.delete(folderId);

    // Prune descendant folders so they do not unexpectedly reappear open later
    if (descendantIds && descendantIds.length > 0) {
      for (const dId of descendantIds) {
        current.delete(dId);
      }
    }

    this.persist(effectiveWsId, scope, current);
  }

  public toggle(
    workspaceId?: string | null,
    folderId?: string | null,
    descendantIds?: string[],
    scope: FolderTreeScope = 'sidebar'
  ): void {
    if (!folderId) return;
    const effectiveWsId = workspaceId || 'global';
    if (this.isExpanded(effectiveWsId, folderId, scope)) {
      this.collapse(effectiveWsId, folderId, descendantIds, scope);
    } else {
      this.expand(effectiveWsId, folderId, scope);
    }
  }

  public clearAll(): void {
    this.cache.clear();
    this.notify();
  }
}

export const folderTreeStore = new FolderTreeStore();
