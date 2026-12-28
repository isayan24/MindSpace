import { useState, useEffect, useCallback, useRef } from 'react';
import type { ResourceItem } from '../../../lib/api';
import { readStorageWithLegacy } from '../../../lib/storage';

const HISTORY_STORAGE_KEY = 'mindspace_nav_preview_history';
const LEGACY_HISTORY_STORAGE_KEY = 'second_brain_nav_preview_history';

function getStoredHistory(): Record<string, string> {
  if (typeof window === 'undefined') return {};
  try {
    const raw = readStorageWithLegacy(HISTORY_STORAGE_KEY, LEGACY_HISTORY_STORAGE_KEY, 'session');
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
}

function setStoredHistory(history: Record<string, string>) {
  if (typeof window === 'undefined') return;
  try {
    sessionStorage.setItem(HISTORY_STORAGE_KEY, JSON.stringify(history));
  } catch {
    // Ignore storage errors
  }
}

export interface UseNavigationHistoryOptions {
  containerKey: string; // e.g., nodeId or `workspace_root_${workspaceId}`
  resources: ResourceItem[];
  initialPreviewId?: string | null;
  onPreviewChange?: (resourceId: string | null) => void;
}

export function useNavigationHistory({
  containerKey,
  resources,
  initialPreviewId,
  onPreviewChange,
}: UseNavigationHistoryOptions) {
  const [activePreviewId, setActivePreviewId] = useState<string | null>(initialPreviewId || null);

  // Keep a stable ref to onPreviewChange to avoid triggering effects when callers pass inline callbacks
  const onPreviewChangeRef = useRef(onPreviewChange);
  useEffect(() => {
    onPreviewChangeRef.current = onPreviewChange;
  }, [onPreviewChange]);

  // Track which containers have already had their history checked on initial entry
  const checkedContainersRef = useRef<Set<string>>(new Set());

  // 1. Sync activePreviewId when initialPreviewId in URL changes
  useEffect(() => {
    setActivePreviewId(initialPreviewId || null);
    if (initialPreviewId && containerKey) {
      const history = getStoredHistory();
      history[containerKey] = initialPreviewId;
      setStoredHistory(history);
    }
  }, [initialPreviewId, containerKey]);

  // 2. Restore history once upon entering a container if no preview is set in URL
  useEffect(() => {
    if (
      !initialPreviewId &&
      containerKey &&
      resources.length > 0 &&
      !checkedContainersRef.current.has(containerKey)
    ) {
      checkedContainersRef.current.add(containerKey);
      const history = getStoredHistory();
      const lastId = history[containerKey];
      // Only restore if the resource still exists in the list
      if (lastId && resources.some((r) => r.id === lastId)) {
        setActivePreviewId(lastId);
        onPreviewChangeRef.current?.(lastId);
      }
    }
  }, [containerKey, resources, initialPreviewId]);

  const selectResource = useCallback(
    (resourceId: string | null) => {
      setActivePreviewId(resourceId);
      onPreviewChangeRef.current?.(resourceId);

      if (resourceId && containerKey) {
        const history = getStoredHistory();
        history[containerKey] = resourceId;
        setStoredHistory(history);
      }
    },
    [containerKey],
  );

  const clearPreview = useCallback(() => {
    setActivePreviewId(null);
    if (containerKey) {
      const history = getStoredHistory();
      delete history[containerKey];
      setStoredHistory(history);
    }
    onPreviewChangeRef.current?.(null);
  }, [containerKey]);

  // Resolve full active resource object from current list
  const activeResource = resources.find((r) => r.id === activePreviewId) || null;

  return {
    activeResource,
    activePreviewId,
    selectResource,
    clearPreview,
  };
}
