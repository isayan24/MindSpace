import type { WorkspaceTab } from '../types';
import { readStorageWithLegacy } from '../../../lib/storage';

const STORAGE_PREFIX = 'mindspace:workspace_tabs:';
const LEGACY_STORAGE_PREFIX = 'secondbrain:workspace_tabs:';
const ACTIVE_TAB_PREFIX = 'mindspace:active_tab:';
const LEGACY_ACTIVE_TAB_PREFIX = 'secondbrain:active_tab:';

function getStorage(): Storage | null {
  if (typeof window !== 'undefined' && window.localStorage) {
    return window.localStorage;
  }
  if (typeof globalThis !== 'undefined' && (globalThis as any).localStorage) {
    return (globalThis as any).localStorage;
  }
  return null;
}

export const tabsStorage = {
  getTabs(workspaceId: string): WorkspaceTab[] {
    const storage = getStorage();
    if (!storage || !workspaceId) return [];
    try {
      const raw = readStorageWithLegacy(
        `${STORAGE_PREFIX}${workspaceId}`,
        `${LEGACY_STORAGE_PREFIX}${workspaceId}`
      );
      if (!raw) return [];
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        return parsed.filter((t: WorkspaceTab) => !t.url?.startsWith('saveme-media://'));
      }
      return [];
    } catch (e) {
      console.warn('[tabsStorage] Failed to read tabs from localStorage:', e);
      return [];
    }
  },

  saveTabs(workspaceId: string, tabs: WorkspaceTab[]): void {
    const storage = getStorage();
    if (!storage || !workspaceId) return;
    try {
      storage.setItem(`${STORAGE_PREFIX}${workspaceId}`, JSON.stringify(tabs));
    } catch (e) {
      console.warn('[tabsStorage] Failed to save tabs to localStorage:', e);
    }
  },

  getActiveTabId(workspaceId: string): string | null {
    const storage = getStorage();
    if (!storage || !workspaceId) return null;
    try {
      return readStorageWithLegacy(
        `${ACTIVE_TAB_PREFIX}${workspaceId}`,
        `${LEGACY_ACTIVE_TAB_PREFIX}${workspaceId}`
      );
    } catch {
      return null;
    }
  },

  saveActiveTabId(workspaceId: string, tabId: string | null): void {
    const storage = getStorage();
    if (!storage || !workspaceId) return;
    try {
      if (tabId) {
        storage.setItem(`${ACTIVE_TAB_PREFIX}${workspaceId}`, tabId);
      } else {
        storage.removeItem(`${ACTIVE_TAB_PREFIX}${workspaceId}`);
      }
    } catch {
      // Ignore
    }
  },

  clearWorkspaceTabs(workspaceId: string): void {
    const storage = getStorage();
    if (!storage || !workspaceId) return;
    try {
      storage.removeItem(`${STORAGE_PREFIX}${workspaceId}`);
      storage.removeItem(`${ACTIVE_TAB_PREFIX}${workspaceId}`);
    } catch {
      // Ignore
    }
  },
};
