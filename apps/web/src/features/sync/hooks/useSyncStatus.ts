import { useState, useEffect, useCallback } from 'react';
import type { DesktopSyncStatus } from '../../../types/electron';

export interface UseSyncStatusResult {
  isDesktop: boolean;
  status: 'idle' | 'syncing' | 'waking' | 'offline' | 'error';
  pendingCount: number;
  lastSyncAt: number | null;
  errorMessage?: string;
  isSyncing: boolean;
  triggerSync: () => Promise<void>;
}

export function useSyncStatus(): UseSyncStatusResult {
  const isDesktop = typeof window !== 'undefined' && Boolean(window.mindSpaceDesktop?.sync);

  const [syncState, setSyncState] = useState<DesktopSyncStatus>({
    status: 'idle',
    pendingCount: 0,
    lastSyncAt: null,
  });

  const [isManualSyncing, setIsManualSyncing] = useState(false);

  useEffect(() => {
    if (!isDesktop || !window.mindSpaceDesktop?.sync) return;

    const syncApi = window.mindSpaceDesktop.sync;

    // 1. Initial status fetch
    syncApi.status().then((current) => {
      setSyncState(current);
    }).catch((err) => {
      console.warn('[useSyncStatus] Failed to fetch initial sync status:', err);
    });

    // 2. Subscribe to background state changes
    const unsubState = syncApi.onStateChange((state) => {
      setSyncState(state);
    });

    // 3. React to browser/native online & offline network events
    const handleOnline = () => {
      syncApi.setOnline(true).catch(console.error);
    };
    const handleOffline = () => {
      syncApi.setOnline(false).catch(console.error);
    };

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);

    // Initial check with browser navigator
    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      syncApi.setOnline(false).catch(console.error);
    }

    return () => {
      unsubState();
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, [isDesktop]);

  const triggerSync = useCallback(async () => {
    if (!isDesktop || !window.mindSpaceDesktop?.sync) return;
    setIsManualSyncing(true);
    try {
      const newState = await window.mindSpaceDesktop.sync.trigger();
      setSyncState(newState);
    } catch (err: any) {
      console.error('[useSyncStatus] Manual trigger failed:', err);
    } finally {
      setIsManualSyncing(false);
    }
  }, [isDesktop]);

  return {
    isDesktop,
    status: syncState.status,
    pendingCount: syncState.pendingCount,
    lastSyncAt: syncState.lastSyncAt,
    errorMessage: syncState.errorMessage,
    isSyncing: syncState.status === 'syncing' || syncState.status === 'waking' || isManualSyncing,
    triggerSync,
  };
}
