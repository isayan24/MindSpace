import { useSyncExternalStore } from 'react';

const STORAGE_KEY = 'mindspace_admin_sidebar_collapsed';

type Listener = () => void;

class SidebarStore {
  private collapsed = false;
  private hydrated = false;
  private listeners = new Set<Listener>();

  private hydrate() {
    if (this.hydrated || typeof window === 'undefined') return;
    this.hydrated = true;
    try {
      this.collapsed = window.localStorage.getItem(STORAGE_KEY) === 'true';
    } catch {
      this.collapsed = false;
    }
  }

  subscribe = (listener: Listener) => {
    this.hydrate();
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };

  getSnapshot = () => {
    this.hydrate();
    return this.collapsed;
  };

  toggle = () => {
    this.hydrate();
    this.collapsed = !this.collapsed;
    try {
      window.localStorage.setItem(STORAGE_KEY, String(this.collapsed));
    } catch {
      // Ignore storage quota / privacy mode errors
    }
    this.listeners.forEach((l) => l());
  };
}

export const sidebarStore = new SidebarStore();

export function useSidebarCollapsed(): boolean {
  return useSyncExternalStore(sidebarStore.subscribe, sidebarStore.getSnapshot, () => false);
}
