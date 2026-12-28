import { describe, it, expect, beforeEach, vi } from 'vitest';
import { sidebarStore, toggleSidebar, setSidebarCollapsed } from './sidebarStore';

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

describe('sidebarStore', () => {
  beforeEach(() => {
    localStorage.clear();
    sidebarStore.reset();
  });

  it('defaults to not collapsed when localStorage is empty', () => {
    expect(sidebarStore.getSnapshot()).toBe(false);
  });

  it('restores collapsed state from localStorage', () => {
    localStorage.setItem('mindspace:sidebar-collapsed', 'true');
    expect(sidebarStore.getSnapshot()).toBe(true);
  });

  it('toggles collapsed state and updates localStorage', () => {
    expect(sidebarStore.getSnapshot()).toBe(false);

    toggleSidebar();
    expect(sidebarStore.getSnapshot()).toBe(true);
    expect(localStorage.getItem('mindspace:sidebar-collapsed')).toBe('true');

    toggleSidebar();
    expect(sidebarStore.getSnapshot()).toBe(false);
    expect(localStorage.getItem('mindspace:sidebar-collapsed')).toBe('false');
  });

  it('sets collapsed state directly with setSidebarCollapsed', () => {
    setSidebarCollapsed(true);
    expect(sidebarStore.getSnapshot()).toBe(true);
    expect(localStorage.getItem('mindspace:sidebar-collapsed')).toBe('true');

    // Setting same state should be a no-op
    setSidebarCollapsed(true);
    expect(sidebarStore.getSnapshot()).toBe(true);

    setSidebarCollapsed(false);
    expect(sidebarStore.getSnapshot()).toBe(false);
    expect(localStorage.getItem('mindspace:sidebar-collapsed')).toBe('false');
  });

  it('notifies registered subscribers on state changes', () => {
    const listener = vi.fn();
    const unsubscribe = sidebarStore.subscribe(listener);

    toggleSidebar();
    expect(listener).toHaveBeenCalledTimes(1);

    setSidebarCollapsed(false);
    expect(listener).toHaveBeenCalledTimes(2);

    unsubscribe();
    toggleSidebar();
    expect(listener).toHaveBeenCalledTimes(2);
  });
});
