import { useState, useRef, useCallback, useEffect } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import type { JSONContent } from '@tiptap/react';
import { api, type ResourceItem } from '../../../lib/api';
import { API_BASE } from '../../../lib/repository/http-repository';
import {
  countNoteWords,
  serializeNoteDocument,
} from '../utils/noteDocument';
import {
  collectNoteMediaIds,
  sanitizeNoteForPersistence,
} from '../utils/noteMediaUtils';

const AUTO_SAVE_DEBOUNCE_MS = 700;
const KEEPALIVE_MAX_BYTES = 60 * 1024; // Safe ceiling under browsers' 64 KiB keepalive limit

export type NoteSaveStatus =
  | 'idle'
  | 'saving'
  | 'saved'
  | 'offline-saved'
  | 'uploading-media'
  | 'error';

export interface NoteSavePayload {
  title: string;
  doc: JSONContent;
}

export interface UseNoteEditorOptions {
  resource: ResourceItem;
}

export function useNoteEditor({ resource }: UseNoteEditorOptions) {
  const queryClient = useQueryClient();
  const [status, setStatus] = useState<NoteSaveStatus>('idle');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [lastSavedAt, setLastSavedAt] = useState<number | null>(null);
  const [uploadingCount, setUploadingCount] = useState(0);

  const isSavingRef = useRef(false);
  const queuedPayloadRef = useRef<NoteSavePayload | null>(null);
  const debounceTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const activeResourceIdRef = useRef(resource.id);
  const activeMetadataRef = useRef(resource.metadata ?? {});
  const isMountedRef = useRef(true);

  activeResourceIdRef.current = resource.id;
  activeMetadataRef.current = resource.metadata ?? {};

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
    };
  }, []);

  const isDesktop = typeof window !== 'undefined' && Boolean(window.mindSpaceDesktop?.isDesktop);

  const performSave = useCallback(
    async (
      payload: NoteSavePayload,
      resourceId: string,
      baseMetadata?: Record<string, unknown>
    ): Promise<ResourceItem | null> => {
      if (!resourceId) return null;

      if (isSavingRef.current) {
        queuedPayloadRef.current = payload;
        if (isMountedRef.current && activeResourceIdRef.current === resourceId) {
          setStatus('saving');
        }
        return null;
      }

      isSavingRef.current = true;
      if (isMountedRef.current && activeResourceIdRef.current === resourceId) {
        setStatus('saving');
        setErrorMessage(null);
      }

      try {
        const sanitizedDoc = sanitizeNoteForPersistence(payload.doc);
        const serializedContent = serializeNoteDocument(sanitizedDoc);
        const wordCount = countNoteWords(sanitizedDoc);
        const mediaObjectIds = collectNoteMediaIds(sanitizedDoc);
        const safeTitle = payload.title.trim() || 'Untitled Note';

        const nextMetadata = {
          ...(baseMetadata ?? activeMetadataRef.current ?? {}),
          noteFormat: 'tiptap-json' as const,
          wordCount,
          mediaObjectIds,
        };

        const updated = await api.resources.update(resourceId, {
          title: safeTitle,
          content: serializedContent,
          metadata: nextMetadata,
        });

        if (activeResourceIdRef.current === resourceId) {
          activeMetadataRef.current = nextMetadata;
        }

        // Keep React Query caches fresh so cards & sidebar reflect edits immediately
        queryClient.setQueryData(['resource', resourceId], updated);
        queryClient.invalidateQueries({ queryKey: ['resources'] });

        if (isMountedRef.current && activeResourceIdRef.current === resourceId) {
          setLastSavedAt(Date.now());
          const offline =
            isDesktop && typeof navigator !== 'undefined' && navigator.onLine === false;
          setStatus(offline ? 'offline-saved' : 'saved');
        }

        return updated;
      } catch (err) {
        console.error('[useNoteEditor] Failed to save note:', err);
        if (isMountedRef.current && activeResourceIdRef.current === resourceId) {
          setStatus('error');
          setErrorMessage(err instanceof Error ? err.message : 'Failed to save note');
        }
        return null;
      } finally {
        isSavingRef.current = false;
        if (queuedPayloadRef.current && activeResourceIdRef.current === resourceId) {
          const next = queuedPayloadRef.current;
          queuedPayloadRef.current = null;
          await performSave(next, resourceId);
        }
      }
    },
    [isDesktop, queryClient]
  );

  const scheduleSave = useCallback(
    (payload: NoteSavePayload) => {
      const resourceId = activeResourceIdRef.current;
      queuedPayloadRef.current = payload;
      setStatus((prev) => (prev === 'uploading-media' ? prev : 'saving'));

      if (debounceTimerRef.current) {
        clearTimeout(debounceTimerRef.current);
      }

      debounceTimerRef.current = setTimeout(() => {
        debounceTimerRef.current = null;
        if (!isSavingRef.current && queuedPayloadRef.current) {
          const pending = queuedPayloadRef.current;
          queuedPayloadRef.current = null;
          void performSave(pending, resourceId);
        }
      }, AUTO_SAVE_DEBOUNCE_MS);
    },
    [performSave]
  );

  const flushSave = useCallback(
    async (overridePayload?: NoteSavePayload) => {
      if (debounceTimerRef.current) {
        clearTimeout(debounceTimerRef.current);
        debounceTimerRef.current = null;
      }

      const payload = overridePayload ?? queuedPayloadRef.current;
      queuedPayloadRef.current = null;
      if (!payload) return null;

      return performSave(payload, activeResourceIdRef.current);
    },
    [performSave]
  );

  const trackUploadStart = useCallback(() => {
    setUploadingCount((c) => c + 1);
    setStatus('uploading-media');
  }, []);

  const trackUploadEnd = useCallback(() => {
    setUploadingCount((c) => {
      const next = Math.max(0, c - 1);
      if (next === 0) {
        setStatus((prev) => (prev === 'uploading-media' ? 'saving' : prev));
      }
      return next;
    });
  }, []);

  // Flush pending changes on unmount or resource switch with captured metadata snapshot
  useEffect(() => {
    const boundResourceId = resource.id;
    const boundMetadata = { ...(resource.metadata ?? {}) };
    return () => {
      if (debounceTimerRef.current) {
        clearTimeout(debounceTimerRef.current);
        debounceTimerRef.current = null;
      }
      if (queuedPayloadRef.current) {
        const pending = queuedPayloadRef.current;
        queuedPayloadRef.current = null;
        void performSave(pending, boundResourceId, boundMetadata);
      }
    };
  }, [resource.id, performSave]);

  // Flush on browser tab hide / window close
  useEffect(() => {
    const handleVisibilityChange = () => {
      if (document.visibilityState === 'hidden' && queuedPayloadRef.current) {
        void flushSave();
      }
    };
    const handleBeforeUnload = () => {
      if (!queuedPayloadRef.current) return;
      const pending = queuedPayloadRef.current;
      const resourceId = activeResourceIdRef.current;

      if (!isDesktop && typeof fetch === 'function' && resourceId) {
        try {
          const sanitizedDoc = sanitizeNoteForPersistence(pending.doc);
          const body = JSON.stringify({
            title: pending.title.trim() || 'Untitled Note',
            content: serializeNoteDocument(sanitizedDoc),
            metadata: {
              ...(activeMetadataRef.current ?? {}),
              noteFormat: 'tiptap-json' as const,
              wordCount: countNoteWords(sanitizedDoc),
              mediaObjectIds: collectNoteMediaIds(sanitizedDoc),
            },
          });

          if (new Blob([body]).size <= KEEPALIVE_MAX_BYTES) {
            if (debounceTimerRef.current) {
              clearTimeout(debounceTimerRef.current);
              debounceTimerRef.current = null;
            }
            queuedPayloadRef.current = null;
            void fetch(`${API_BASE}/resources/${encodeURIComponent(resourceId)}`, {
              method: 'PATCH',
              headers: { 'Content-Type': 'application/json' },
              credentials: 'include',
              keepalive: true,
              body,
            });
            return;
          }
        } catch {
          // Fall through to standard flushSave
        }
      }

      void flushSave();
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);
    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => {
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      window.removeEventListener('beforeunload', handleBeforeUnload);
    };
  }, [flushSave]);

  return {
    status,
    errorMessage,
    lastSavedAt,
    uploadingCount,
    scheduleSave,
    flushSave,
    trackUploadStart,
    trackUploadEnd,
  };
}
