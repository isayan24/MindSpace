import { useSyncExternalStore } from 'react';
import { readStorageWithLegacy } from '../../../lib/storage';

type Listener = () => void;

const STORAGE_KEY = 'mindspace:sidebar-collapsed';
const LEGACY_STORAGE_KEY = 'saveme:sidebar-collapsed';

class SidebarStore {
  private collapsed: boolean = false;
  private listeners = new Set<Listener>();
  private initialized: boolean = false;

  private getStorage(): Storage | null {
    if (typeof window !== 'undefined' && window.localStorage) {
      return window.localStorage;
    }
    if (typeof globalThis !== 'undefined' && (globalThis as any).localStorage) {
      return (globalThis as any).localStorage;
    }
    return null;
  }

  private initIfNeeded(): void {
    if (this.initialized) return;
    this.initialized = true;
    const storage = this.getStorage();
    if (storage) {
      try {
        this.collapsed = readStorageWithLegacy(STORAGE_KEY, LEGACY_STORAGE_KEY) === 'true';
      } catch {
        this.collapsed = false;
      }
    }
  }

  private persist(): void {
    const storage = this.getStorage();
    if (storage) {
      try {
        storage.setItem(STORAGE_KEY, String(this.collapsed));
      } catch {
        // Ignore write errors in storage
      }
    }
    this.notify();
  }

  private notify(): void {
    for (const listener of this.listeners) {
      try {
        listener();
      } catch (err) {
        console.error('[sidebarStore] listener error:', err);
      }
    }
  }

  public subscribe = (listener: Listener): (() => void) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };

  public getSnapshot = (): boolean => {
    this.initIfNeeded();
    return this.collapsed;
  };

  public getServerSnapshot = (): boolean => {
    return false;
  };

  public toggle = (): void => {
    this.initIfNeeded();
    this.collapsed = !this.collapsed;
    this.persist();
  };

  public setCollapsed = (collapsed: boolean): void => {
    this.initIfNeeded();
    if (this.collapsed === collapsed) return;
    this.collapsed = collapsed;
    this.persist();
  };

  public reset = (): void => {
    this.collapsed = false;
    this.initialized = false;
    this.listeners.clear();
  };
}

export const sidebarStore = new SidebarStore();

export function useSidebarStore(): boolean {
  return useSyncExternalStore(
    sidebarStore.subscribe,
    sidebarStore.getSnapshot,
    sidebarStore.getServerSnapshot
  );
}

export const toggleSidebar = () => sidebarStore.toggle();
export const setSidebarCollapsed = (collapsed: boolean) => sidebarStore.setCollapsed(collapsed);
