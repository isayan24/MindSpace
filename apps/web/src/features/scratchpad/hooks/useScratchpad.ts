import { useState, useRef, useCallback, useEffect, useMemo } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { api, type ScratchpadItem } from '../../../lib/api';

const AUTO_SAVE_DEBOUNCE_MS = 800;

export interface ScratchpadData {
  elements: unknown[];
  appState?: Record<string, unknown>;
  files?: Record<string, unknown>;
  version?: number;
}

export type PendingFlushProvider = () => Promise<ScratchpadData | null>;

export function useScratchpad(workspaceId: string) {
  const queryClient = useQueryClient();
  const [isSaving, setIsSaving] = useState(false);
  const [lastSavedAt, setLastSavedAt] = useState<number | null>(null);
  const [localSavedVersion, setLocalSavedVersion] = useState<number | null>(null);

  // Sequential single-flight mutex & coalescing buffer
  const isSavingRef = useRef<boolean>(false);
  const queuedPayloadRef = useRef<ScratchpadData | null>(null);
  const debounceTimerRef = useRef<NodeJS.Timeout | null>(null);
  const localSavedVersionRef = useRef<number>(0);
  const activeWorkspaceIdRef = useRef<string>(workspaceId);
  const pendingFlushProviderRef = useRef<PendingFlushProvider | null>(null);

  activeWorkspaceIdRef.current = workspaceId;

  const queryKey = useMemo(() => ['scratchpad', workspaceId] as const, [workspaceId]);

  const registerPendingFlushProvider = useCallback((provider: PendingFlushProvider | null) => {
    pendingFlushProviderRef.current = provider;
  }, []);

  const { data: scratchpad, isLoading, error, refetch } = useQuery<ScratchpadItem | null>({
    queryKey,
    queryFn: async () => {
      if (!workspaceId) return null;
      return api.scratchpads.get(workspaceId);
    },
    enabled: Boolean(workspaceId),
    staleTime: 1000 * 60 * 5, // 5 minutes fresh
  });

  // Keep localSavedVersionRef in sync with initial loaded scratchpad if not yet set
  useEffect(() => {
    if (scratchpad?.version && localSavedVersionRef.current === 0) {
      localSavedVersionRef.current = scratchpad.version;
      setLocalSavedVersion(scratchpad.version);
    }
  }, [scratchpad?.version, workspaceId]);

  /**
   * Internal sequential save executor:
   * Guarantees strictly 1 in-flight mutation at a time.
   * If new edits arrive while a save is in flight, they are buffered into
   * `queuedPayloadRef` and executed immediately in a trailing single-flight pass.
   */
  const performSave = useCallback(
    async (payload: ScratchpadData): Promise<ScratchpadItem | null> => {
      if (!workspaceId) return null;
      const saveWorkspaceId = workspaceId;

      // If already saving, buffer into pending slot and let the active save's finally block pick it up
      if (isSavingRef.current) {
        queuedPayloadRef.current = payload;
        setIsSaving(true);
        return null;
      }

      isSavingRef.current = true;
      setIsSaving(true);

      try {
        const saved = await api.scratchpads.save(saveWorkspaceId, {
          elements: payload.elements,
          appState: payload.appState,
          files: payload.files,
          version: payload.version ?? localSavedVersionRef.current,
        });

        queryClient.setQueryData(['scratchpad', saveWorkspaceId], saved);

        if (activeWorkspaceIdRef.current === saveWorkspaceId) {
          if (saved?.version) {
            localSavedVersionRef.current = saved.version;
            setLocalSavedVersion(saved.version);
          }
          setLastSavedAt(Date.now());
        }
        return saved;
      } catch (err) {
        console.error('[useScratchpad] Failed to save scratchpad:', err);
        return null;
      } finally {
        if (activeWorkspaceIdRef.current === saveWorkspaceId) {
          isSavingRef.current = false;

          // If new edits were queued while saving, execute the trailing coalesced payload
          if (queuedPayloadRef.current) {
            const nextPayload = queuedPayloadRef.current;
            queuedPayloadRef.current = null;
            await performSave(nextPayload);
          } else {
            setIsSaving(false);
          }
        }
      }
    },
    [workspaceId, queryClient]
  );

  const saveImmediate = useCallback(
    async (payload: ScratchpadData) => {
      if (debounceTimerRef.current) {
        clearTimeout(debounceTimerRef.current);
        debounceTimerRef.current = null;
      }
      return performSave(payload);
    },
    [performSave]
  );

  const saveDebounced = useCallback(
    (payload: ScratchpadData) => {
      // Buffer latest payload for coalescing
      queuedPayloadRef.current = payload;
      setIsSaving(true);

      if (debounceTimerRef.current) {
        clearTimeout(debounceTimerRef.current);
      }

      debounceTimerRef.current = setTimeout(() => {
        debounceTimerRef.current = null;
        if (!isSavingRef.current && queuedPayloadRef.current) {
          const payloadToSave = queuedPayloadRef.current;
          queuedPayloadRef.current = null;
          performSave(payloadToSave);
        }
        // If isSavingRef.current is true, the active save's finally block
        // will automatically pick up queuedPayloadRef.current when it resolves
      }, AUTO_SAVE_DEBOUNCE_MS);
    },
    [performSave]
  );

  // Flush pending changes on unmount or workspace switch and reset per-workspace state
  useEffect(() => {
    const flushWorkspaceId = workspaceId;
    return () => {
      if (debounceTimerRef.current) {
        clearTimeout(debounceTimerRef.current);
        debounceTimerRef.current = null;
      }
      const queuedOnUnmount = queuedPayloadRef.current;
      queuedPayloadRef.current = null;
      const versionAtUnmount = localSavedVersionRef.current;
      const flushProvider = pendingFlushProviderRef.current;
      pendingFlushProviderRef.current = null;

      const persistFinal = (payloadToFlush: ScratchpadData | null) => {
        if (!payloadToFlush || !flushWorkspaceId) return;
        api.scratchpads
          .save(flushWorkspaceId, {
            elements: payloadToFlush.elements,
            appState: payloadToFlush.appState,
            files: payloadToFlush.files,
            version: payloadToFlush.version ?? versionAtUnmount,
          })
          .then((saved) => {
            if (saved) {
              queryClient.setQueryData(['scratchpad', flushWorkspaceId], saved);
            }
          })
          .catch((err) => {
            console.error('[useScratchpad] Error flushing unmounted scratchpad:', err);
          });
      };

      if (flushProvider) {
        flushProvider()
          .then((freshPayload) => {
            persistFinal(freshPayload ?? queuedOnUnmount);
          })
          .catch(() => {
            persistFinal(queuedOnUnmount);
          });
      } else {
        persistFinal(queuedOnUnmount);
      }

      isSavingRef.current = false;
      localSavedVersionRef.current = 0;
      setLocalSavedVersion(null);
      setIsSaving(false);
    };
  }, [workspaceId, queryClient]);

  return {
    scratchpad,
    isLoading,
    error,
    refetch,
    isSaving,
    lastSavedAt,
    localSavedVersion,
    localSavedVersionRef,
    saveDebounced,
    saveImmediate,
    registerPendingFlushProvider,
  };
}
