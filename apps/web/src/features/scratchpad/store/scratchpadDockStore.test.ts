import { describe, it, expect, beforeEach } from 'vitest';
import {
  scratchpadDockStore,
  MIN_DOCK_WIDTH,
  MAX_DOCK_WIDTH,
  MIN_RESOURCE_WIDTH,
  DEFAULT_DOCK_WIDTH,
} from './scratchpadDockStore';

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

describe('scratchpadDockStore', () => {
  beforeEach(() => {
    localStorage.clear();
    scratchpadDockStore.setOpen(false);
    scratchpadDockStore.setExpanded(false);
    scratchpadDockStore.setWidth(DEFAULT_DOCK_WIDTH);
  });

  it('initializes with dock closed by default', () => {
    expect(scratchpadDockStore.getState().isOpen).toBe(false);
    expect(scratchpadDockStore.getState().isExpanded).toBe(false);
  });

  it('opens and closes the dock and updates localStorage', () => {
    scratchpadDockStore.open();
    expect(scratchpadDockStore.getState().isOpen).toBe(true);
    expect(localStorage.getItem('mindspace:scratchpad-open')).toBe('true');

    scratchpadDockStore.close();
    expect(scratchpadDockStore.getState().isOpen).toBe(false);
    expect(localStorage.getItem('mindspace:scratchpad-open')).toBe('false');
  });

  it('toggles the dock open state', () => {
    expect(scratchpadDockStore.getState().isOpen).toBe(false);

    scratchpadDockStore.toggle();
    expect(scratchpadDockStore.getState().isOpen).toBe(true);

    scratchpadDockStore.toggle();
    expect(scratchpadDockStore.getState().isOpen).toBe(false);
  });

  it('toggles expanded mode and ensures open state', () => {
    expect(scratchpadDockStore.getState().isExpanded).toBe(false);

    scratchpadDockStore.toggleExpanded();
    expect(scratchpadDockStore.getState().isExpanded).toBe(true);
    expect(scratchpadDockStore.getState().isOpen).toBe(true);

    scratchpadDockStore.setExpanded(false);
    expect(scratchpadDockStore.getState().isExpanded).toBe(false);
  });

  it('resets isExpanded to false when closed or toggled off', () => {
    scratchpadDockStore.open();
    scratchpadDockStore.setExpanded(true);
    expect(scratchpadDockStore.getState().isOpen).toBe(true);
    expect(scratchpadDockStore.getState().isExpanded).toBe(true);

    scratchpadDockStore.close();
    expect(scratchpadDockStore.getState().isOpen).toBe(false);
    expect(scratchpadDockStore.getState().isExpanded).toBe(false);

    // Test with toggle()
    scratchpadDockStore.open();
    scratchpadDockStore.setExpanded(true);
    expect(scratchpadDockStore.getState().isExpanded).toBe(true);

    scratchpadDockStore.toggle();
    expect(scratchpadDockStore.getState().isOpen).toBe(false);
    expect(scratchpadDockStore.getState().isExpanded).toBe(false);
  });

  it('clamps dock width to valid ranges and persists to localStorage', () => {
    scratchpadDockStore.setWidth(750);
    expect(scratchpadDockStore.getState().dockWidth).toBe(750);
    expect(localStorage.getItem('mindspace:scratchpad-width')).toBe('750');

    // Test minimum clamp (< MIN_DOCK_WIDTH clamped to MIN_DOCK_WIDTH)
    scratchpadDockStore.setWidth(200);
    expect(scratchpadDockStore.getState().dockWidth).toBe(MIN_DOCK_WIDTH);

    // Test maximum clamp (> MAX_DOCK_WIDTH clamped to MAX_DOCK_WIDTH)
    scratchpadDockStore.setWidth(2000);
    expect(scratchpadDockStore.getState().dockWidth).toBe(MAX_DOCK_WIDTH);
  });

  it('clamps dock width with maxAvailableWidth to preserve resource pane', () => {
    // Total available 1000px, min resource 380px -> max dock width is 620px
    scratchpadDockStore.setWidth(800, 1000);
    expect(scratchpadDockStore.getState().dockWidth).toBe(1000 - MIN_RESOURCE_WIDTH);
  });

  it('resets to 50/50 balanced split', () => {
    scratchpadDockStore.resetToBalanced(1200);
    expect(scratchpadDockStore.getState().dockWidth).toBe(600);
  });

  it('notifies subscribers on state changes', () => {
    let callCount = 0;
    const unsubscribe = scratchpadDockStore.subscribe(() => {
      callCount++;
    });

    scratchpadDockStore.open();
    expect(callCount).toBe(1);

    scratchpadDockStore.setWidth(620);
    expect(callCount).toBe(2);

    scratchpadDockStore.setExpanded(true);
    expect(callCount).toBe(3);

    unsubscribe();
    scratchpadDockStore.close();
    expect(callCount).toBe(3); // no further calls after unsubscribe
  });
});
