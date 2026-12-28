import { useState, useEffect, useCallback } from 'react';
import type { ResourceViewMode } from '../features/resources/components/ViewModeToggle';

export const VIEW_MODE_STORAGE_KEY = 'mindspace:view_mode';

const LEGACY_VIEW_MODE_KEYS = [
  'mindspace:view-mode',
  'secondbrain:view_mode',
  'saveme:view-mode',
] as const;

const VALID_VIEW_MODES = new Set<ResourceViewMode>(['headlines', 'list', 'cards']);

function isValidViewMode(value: string | null): value is ResourceViewMode {
  return value !== null && VALID_VIEW_MODES.has(value as ResourceViewMode);
}

export function getStoredViewMode(fallback: ResourceViewMode = 'cards'): ResourceViewMode {
  if (typeof window === 'undefined') return fallback;
  try {
    const current = window.localStorage.getItem(VIEW_MODE_STORAGE_KEY);
    if (isValidViewMode(current)) return current;

    for (const legacyKey of LEGACY_VIEW_MODE_KEYS) {
      const legacyValue = window.localStorage.getItem(legacyKey);
      if (isValidViewMode(legacyValue)) {
        try {
          window.localStorage.setItem(VIEW_MODE_STORAGE_KEY, legacyValue);
          window.localStorage.removeItem(legacyKey);
        } catch {
          // Ignore quota / privacy mode write errors
        }
        return legacyValue;
      }
    }
  } catch {
    // Ignore storage access errors (e.g., restricted context)
  }
  return fallback;
}

export function setStoredViewMode(mode: ResourceViewMode): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(VIEW_MODE_STORAGE_KEY, mode);
  } catch {
    // Ignore quota / privacy mode write errors
  }
}

/**
 * SSR-safe hook that initializes to `fallback` during SSR and initial hydration,
 * then syncs the persisted preference inside `useEffect` to avoid hydration mismatches.
 */
export function useStoredViewMode(
  fallback: ResourceViewMode = 'cards',
): [ResourceViewMode, (mode: ResourceViewMode) => void] {
  const [activeView, setActiveView] = useState<ResourceViewMode>(fallback);

  useEffect(() => {
    const stored = getStoredViewMode(fallback);
    if (stored !== fallback) {
      setActiveView(stored);
    }
  }, [fallback]);

  const handleViewChange = useCallback((mode: ResourceViewMode) => {
    setActiveView(mode);
    setStoredViewMode(mode);
  }, []);

  return [activeView, handleViewChange];
}
