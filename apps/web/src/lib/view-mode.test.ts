import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { getStoredViewMode, setStoredViewMode, VIEW_MODE_STORAGE_KEY } from './view-mode';

function createMemoryStorage(): Storage {
  const store = new Map<string, string>();
  return {
    get length() {
      return store.size;
    },
    clear() {
      store.clear();
    },
    getItem(key: string) {
      return store.has(key) ? store.get(key)! : null;
    },
    key(index: number) {
      return Array.from(store.keys())[index] ?? null;
    },
    removeItem(key: string) {
      store.delete(key);
    },
    setItem(key: string, value: string) {
      store.set(key, String(value));
    },
  };
}

describe('view-mode storage helper', () => {
  let storage: Storage;
  const originalWindow = (globalThis as any).window;

  beforeEach(() => {
    storage = createMemoryStorage();
    (globalThis as any).window = { localStorage: storage };
  });

  afterEach(() => {
    if (originalWindow === undefined) {
      delete (globalThis as any).window;
    } else {
      (globalThis as any).window = originalWindow;
    }
  });

  it('returns fallback when nothing is stored', () => {
    expect(getStoredViewMode('cards')).toBe('cards');
    expect(getStoredViewMode('list')).toBe('list');
  });

  it('reads and writes the canonical key consistently', () => {
    setStoredViewMode('headlines');
    expect(storage.getItem(VIEW_MODE_STORAGE_KEY)).toBe('headlines');
    expect(getStoredViewMode()).toBe('headlines');
  });

  it('migrates legacy hyphenated key to canonical key', () => {
    storage.setItem('mindspace:view-mode', 'list');
    expect(getStoredViewMode('cards')).toBe('list');
    expect(storage.getItem(VIEW_MODE_STORAGE_KEY)).toBe('list');
  });

  it('ignores invalid stored values and falls back cleanly', () => {
    storage.setItem(VIEW_MODE_STORAGE_KEY, 'grid-broken');
    expect(getStoredViewMode('cards')).toBe('cards');
  });
});
