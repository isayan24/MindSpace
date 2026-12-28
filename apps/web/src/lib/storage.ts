function getBrowserStorage(type: 'local' | 'session'): Storage | null {
  try {
    if (typeof window !== 'undefined') {
      const storage = type === 'local' ? window.localStorage : window.sessionStorage;
      if (storage) return storage;
    }
    if (typeof globalThis !== 'undefined') {
      const storage = (globalThis as Record<string, unknown>)[
        type === 'local' ? 'localStorage' : 'sessionStorage'
      ] as Storage | undefined;
      if (storage) return storage;
    }
  } catch {
    // Storage access can throw in restricted or private browsing contexts.
  }
  return null;
}

export function readStorageWithLegacy(
  newKey: string,
  legacyKey: string,
  type: 'local' | 'session' = 'local'
): string | null {
  const storage = getBrowserStorage(type);
  if (!storage) return null;
  try {
    const current = storage.getItem(newKey);
    if (current !== null) return current;
    const legacy = storage.getItem(legacyKey);
    if (legacy !== null) {
      storage.setItem(newKey, legacy);
      storage.removeItem(legacyKey);
      return legacy;
    }
  } catch {
    // Ignore storage read/write errors.
  }
  return null;
}
