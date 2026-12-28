import React, { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  Excalidraw,
  MainMenu,
  WelcomeScreen,
  reconcileElements,
  restoreElements,
  viewportCoordsToSceneCoords,
  getSceneVersion,
  CaptureUpdateAction,
} from '@excalidraw/excalidraw';
import type {
  ExcalidrawImperativeAPI,
  BinaryFiles,
  AppState,
} from '@excalidraw/excalidraw/types';
import '@excalidraw/excalidraw/index.css';
import '../styles/excalidraw-truecolor.css';
import {
  Maximize2,
  Minimize2,
  X,
  Check,
  Loader2,
  Sparkles,
} from 'lucide-react';
import { useTheme } from '../../../hooks/useTheme';
import { applyThemeToDocument } from '../../../lib/theme';
import { useScratchpad, type ScratchpadData } from '../hooks/useScratchpad';
import { useScratchpadMedia, type PersistedMediaUrls } from '../hooks/useScratchpadMedia';
import {
  TRUECOLOR_DARK_BG,
  LEGACY_LIGHT_BG,
  BoundedDataUrlCache,
  buildWhiteboardCanvasPicks,
  clearInternalMindSpaceClipboard,
  cloneExcalidrawElementsForPaste,
  computeExcalidrawClipboardOffset,
  dataUrlToFile,
  hydrateClipboardPayloadForExport,
  hydrateScratchpadFiles,
  normalizeSceneForTrueColor,
  parseExcalidrawClipboardPayload,
  recordInternalMindSpaceClipboard,
  resolveActiveWhiteboardColors,
  restoreInternalMindSpaceElementsIfMatched,
  sanitizeFilesForPersistence,
  shouldBlockEmptyOverwrite,
  toCanonicalMediaUrl,
} from '../utils/scratchpadMediaUtils';
import { decodeBatchDragData } from '../../explorer/utils/dragUtils';
import { api, type ScratchpadItem } from '../../../lib/api';
import { resolveMediaUrl } from '../../../lib/media';
import { toastStore } from '../../../components/ui/toast/toastStore';

interface ClipboardPatchState {
  clipboard: Clipboard;
  originalWriteText: (text: string) => Promise<void>;
  ownDescriptor: PropertyDescriptor | undefined;
  handlers: Array<(text: string) => Promise<void>>;
}

let clipboardPatchState: ClipboardPatchState | null = null;
const sharedCopyDataUrlCache = new BoundedDataUrlCache();

function restoreClipboardPatch(state: ClipboardPatchState): void {
  try {
    if (state.ownDescriptor) {
      Object.defineProperty(state.clipboard, 'writeText', state.ownDescriptor);
    } else {
      delete (state.clipboard as any).writeText;
    }
  } catch {
    // Ignore non-configurable restore failures during teardown
  }
}

export interface ExcalidrawLazyProps {
  workspaceId: string;
  isSplitView?: boolean;
  onClose?: () => void;
  onToggleExpand?: () => void;
  isExpanded?: boolean;
  initialScratchpad: ScratchpadItem | null;
  scratchpadHook: ReturnType<typeof useScratchpad>;
}

interface ParsedInitialData {
  elements: any[];
  appState: Record<string, any> & { theme: 'dark' | 'light'; viewBackgroundColor?: string };
  files: BinaryFiles;
}

const MAX_PASTED_IMAGE_DIM = 600;
const DIRTY_COALESCE_MS = 250;
const UNMOUNT_UPLOAD_WAIT_MS = 4000;

function generateElementId(prefix = 'el'): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 9)}`;
}

/**
 * Decodes natural image dimensions asynchronously so pasted/dropped images retain
 * their true aspect ratio instead of being stretched to a fixed 300x200 box.
 */
async function getImageDisplayDimensions(file: File): Promise<{ width: number; height: number }> {
  const fallback = { width: 300, height: 200 };
  if (typeof createImageBitmap !== 'function') return fallback;

  try {
    const bitmap = await createImageBitmap(file);
    const { width: natW, height: natH } = bitmap;
    bitmap.close();
    if (!natW || !natH) return fallback;
    const scale = Math.min(1, MAX_PASTED_IMAGE_DIM / natW, MAX_PASTED_IMAGE_DIM / natH);
    return {
      width: Math.max(40, Math.round(natW * scale)),
      height: Math.max(40, Math.round(natH * scale)),
    };
  } catch {
    return fallback;
  }
}

/**
 * Builds fully formed Excalidraw image elements via `restoreElements` so every
 * required property (`id`, `backgroundColor`, `strokeColor`, `fillStyle`, `scale`,
 * `version`, `versionNonce`, `seed`, `index`, `groupIds`, `boundElements`) is populated.
 */
function buildValidImageElement(params: {
  fileId: string;
  x: number;
  y: number;
  width: number;
  height: number;
}) {
  const restored = restoreElements(
    [
      {
        id: generateElementId('img'),
        type: 'image',
        x: params.x,
        y: params.y,
        width: params.width,
        height: params.height,
        fileId: params.fileId as any,
        status: 'saved',
        scale: [1, 1],
        backgroundColor: 'transparent',
        strokeColor: 'transparent',
        fillStyle: 'solid',
      } as any,
    ],
    null
  );
  return restored[0];
}

/**
 * Converts client coordinates (or the viewport center when omitted) into exact
 * Excalidraw scene coordinates using Excalidraw's own `viewportCoordsToSceneCoords`.
 */
function resolveTargetScenePoint(
  appState: AppState,
  canvasContainer: HTMLElement | null,
  clientPoint?: { clientX: number; clientY: number } | null
): { x: number; y: number } {
  const rect = canvasContainer?.getBoundingClientRect();
  const offsetLeft = appState.offsetLeft || rect?.left || 0;
  const offsetTop = appState.offsetTop || rect?.top || 0;
  const width = appState.width || rect?.width || 800;
  const height = appState.height || rect?.height || 600;

  const targetClient = clientPoint ?? {
    clientX: offsetLeft + width / 2,
    clientY: offsetTop + height / 2,
  };

  return viewportCoordsToSceneCoords(targetClient, {
    zoom: appState.zoom,
    offsetLeft,
    offsetTop,
    scrollX: appState.scrollX,
    scrollY: appState.scrollY,
  });
}

function parseInitialData(
  scratchpad: ScratchpadItem | null | undefined,
  isDarkMode: boolean,
  themeColors?: { canvasBg: string; ink: string }
): ParsedInitialData {
  if (!scratchpad) {
    const normalized = normalizeSceneForTrueColor({
      elements: [],
      appState: {},
      files: {},
      isDarkMode,
      targetBg: themeColors?.canvasBg,
      targetInk: themeColors?.ink,
    });
    return {
      elements: normalized.elements,
      appState: normalized.appState as ParsedInitialData['appState'],
      files: {},
    };
  }

  let elements: any[] = [];
  let appState: Record<string, any> = {};
  let files: BinaryFiles = {};

  try {
    elements = Array.isArray(scratchpad.elements)
      ? scratchpad.elements
      : JSON.parse((scratchpad.elements as any) || '[]');
  } catch {}

  try {
    appState =
      typeof scratchpad.appState === 'object' && scratchpad.appState !== null
        ? scratchpad.appState
        : JSON.parse((scratchpad.appState as any) || '{}');
  } catch {}

  try {
    const rawFiles =
      typeof scratchpad.files === 'object' && scratchpad.files !== null
        ? (scratchpad.files as BinaryFiles)
        : JSON.parse((scratchpad.files as any) || '{}');
    files = hydrateScratchpadFiles(rawFiles);
  } catch {}

  const normalized = normalizeSceneForTrueColor({
    elements,
    appState,
    files,
    isDarkMode,
    targetBg: themeColors?.canvasBg,
    targetInk: themeColors?.ink,
  });

  // Run Excalidraw's own restoreElements so any legacy/partial persisted elements
  // (e.g. missing backgroundColor, version, seed, or scale) are safely repaired on load.
  const repairedElements = restoreElements(normalized.elements as any, null, {
    repairBindings: true,
  });

  return {
    elements: repairedElements,
    appState: normalized.appState as ParsedInitialData['appState'],
    files,
  };
}

function computeSceneFingerprint(
  elements: readonly any[],
  files?: Record<string, unknown>,
  bgColor?: string
): string {
  const parts: string[] = [];
  for (let i = 0; i < elements.length; i++) {
    const el = elements[i];
    if (el) {
      parts.push(`${el.id}:${el.version}:${el.versionNonce}:${el.isDeleted ? 1 : 0}`);
    }
  }
  const fileParts: string[] = [];
  if (files) {
    for (const key of Object.keys(files).sort()) {
      const url = (files[key] as { dataURL?: unknown })?.dataURL;
      if (typeof url === 'string') {
        const tag =
          url.startsWith('blob:') || url.startsWith('data:image/')
            ? 'pending'
            : toCanonicalMediaUrl(url);
        fileParts.push(`${key}=${tag}`);
      }
    }
  }
  return `${parts.join('|')}#${fileParts.join(',')}#${bgColor || ''}`;
}

export default function ExcalidrawLazy({
  workspaceId,
  isSplitView = false,
  onClose,
  onToggleExpand,
  isExpanded = false,
  initialScratchpad,
  scratchpadHook,
}: ExcalidrawLazyProps) {
  const { theme } = useTheme();
  const { data: workspaces } = useQuery({
    queryKey: ['workspaces'],
    queryFn: () => api.workspaces.list(),
    staleTime: 60_000,
    enabled: Boolean(workspaceId),
  });
  const workspaceName = workspaces?.find((w) => w.id === workspaceId)?.name;
  const whiteboardTitle = workspaceName ? `${workspaceName} Whiteboard` : 'Workspace Whiteboard';
  const [excalidrawAPI, setExcalidrawAPI] = useState<ExcalidrawImperativeAPI | null>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const canvasWrapperRef = useRef<HTMLDivElement>(null);
  const convertedBase64FilesRef = useRef<Set<string>>(new Set());
  const canonicalFileUrlsRef = useRef<Record<string, string>>({});
  const blobUrlsToRevokeRef = useRef<Set<string>>(new Set());
  const pendingUploadPromisesRef = useRef<Set<Promise<unknown>>>(new Set());
  const hadNonEmptySceneRef = useRef<boolean>(false);
  const hasUserInteractedRef = useRef<boolean>(false);
  const lastInteractedInsideRef = useRef<boolean>(false);
  const lastCanvasPointerRef = useRef<{ clientX: number; clientY: number } | null>(null);
  const prevThemeSyncRef = useRef<{
    isDarkMode: boolean;
    designSystem: string;
    canvasBg: string;
    ink: string;
  } | null>(null);
  const dirtySaveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const hasDirtySceneRef = useRef<boolean>(false);
  const latestSceneSnapshotRef = useRef<{
    elements: readonly any[];
    appState: AppState;
    files: BinaryFiles;
  } | null>(null);
  const lastScannedFilesRef = useRef<BinaryFiles | null>(null);
  const lastCheckedSummaryRef = useRef<{
    sceneVersion: number;
    elementCount: number;
    bgColor: string | undefined;
    filesRef: BinaryFiles | null;
  } | null>(null);

  const isDarkMode = useMemo(() => {
    if (theme.mode === 'dark') return true;
    if (theme.mode === 'light') return false;
    return typeof window !== 'undefined' && window.matchMedia('(prefers-color-scheme: dark)').matches;
  }, [theme.mode]);
  const isDarkModeRef = useRef<boolean>(isDarkMode);
  isDarkModeRef.current = isDarkMode;

  const [themeColors, setThemeColors] = useState(() =>
    resolveActiveWhiteboardColors(isDarkMode)
  );
  const canvasBgPicks = useMemo(
    () =>
      buildWhiteboardCanvasPicks({
        isDarkMode,
        canvasBg: themeColors.canvasBg,
        secondaryBg: themeColors.secondaryBg,
      }),
    [isDarkMode, themeColors.canvasBg, themeColors.secondaryBg]
  );

  const {
    scratchpad,
    isSaving,
    lastSavedAt,
    localSavedVersionRef,
    saveDebounced,
    registerPendingFlushProvider,
  } = scratchpadHook;

  const { processImageFile, processBase64DataUrl } = useScratchpadMedia(workspaceId);

  // Compute initial scene data ONCE on mount with the preloaded scratchpad data
  const initialData = useMemo(() => {
    const parsed = parseInitialData(initialScratchpad, isDarkMode, themeColors);
    hadNonEmptySceneRef.current = parsed.elements.some((el) => el && !el.isDeleted);
    for (const [fId, fileObj] of Object.entries(parsed.files || {})) {
      const url = (fileObj as { dataURL?: unknown })?.dataURL;
      if (typeof url === 'string' && !url.startsWith('blob:') && !url.startsWith('data:image/')) {
        canonicalFileUrlsRef.current[fId] = toCanonicalMediaUrl(url);
      }
    }
    return parsed;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Baseline fingerprint initialized to the loaded data to prevent saving on mount
  const lastSavedFingerprintRef = useRef<string>(
    computeSceneFingerprint(
      initialData.elements,
      initialData.files,
      initialData.appState?.viewBackgroundColor
    )
  );

  const [canvasBgColor, setCanvasBgColor] = useState<string>(
    () => initialData.appState?.viewBackgroundColor || themeColors.canvasBg || (isDarkMode ? TRUECOLOR_DARK_BG : LEGACY_LIGHT_BG)
  );

  const currentVersionRef = useRef<number>(
    (initialScratchpad?.version || scratchpad?.version) || 0
  );

  // Revoke optimistic blob: URLs only on unmount (Excalidraw retains initial dataURL in this.files)
  useEffect(() => {
    const blobSet = blobUrlsToRevokeRef.current;
    return () => {
      if (dirtySaveTimerRef.current) {
        clearTimeout(dirtySaveTimerRef.current);
        dirtySaveTimerRef.current = null;
      }
      for (const url of blobSet) {
        URL.revokeObjectURL(url);
      }
      blobSet.clear();
    };
  }, []);

  // Track pointer/focus location so window-level paste knows if the whiteboard is active
  useEffect(() => {
    const updateActiveOrigin = (target: EventTarget | null) => {
      const container = containerRef.current;
      if (!container || !(target instanceof Node)) {
        lastInteractedInsideRef.current = false;
        return;
      }
      const inside = container.contains(target);
      lastInteractedInsideRef.current = inside;
      if (inside) {
        hasUserInteractedRef.current = true;
      } else {
        lastCanvasPointerRef.current = null;
      }
    };

    const onPointerDown = (ev: PointerEvent) => updateActiveOrigin(ev.target);
    const onFocusIn = (ev: FocusEvent) => updateActiveOrigin(ev.target);
    const onWindowBlur = () => {
      lastInteractedInsideRef.current = false;
      lastCanvasPointerRef.current = null;
    };
    const onVisibilityChange = () => {
      if (document.hidden) {
        lastInteractedInsideRef.current = false;
        lastCanvasPointerRef.current = null;
      }
    };

    window.addEventListener('pointerdown', onPointerDown, true);
    window.addEventListener('focusin', onFocusIn, true);
    window.addEventListener('blur', onWindowBlur);
    document.addEventListener('visibilitychange', onVisibilityChange);
    return () => {
      window.removeEventListener('pointerdown', onPointerDown, true);
      window.removeEventListener('focusin', onFocusIn, true);
      window.removeEventListener('blur', onWindowBlur);
      document.removeEventListener('visibilitychange', onVisibilityChange);
    };
  }, []);

  // Sync MindSpace theme preset & light/dark mode changes using True-Color normalization
  useEffect(() => {
    applyThemeToDocument(theme);
    const nextColors = resolveActiveWhiteboardColors(isDarkMode);
    setThemeColors((prevColors) =>
      prevColors.canvasBg === nextColors.canvasBg &&
      prevColors.ink === nextColors.ink &&
      prevColors.secondaryBg === nextColors.secondaryBg
        ? prevColors
        : nextColors
    );

    if (!excalidrawAPI) return;
    const prev = prevThemeSyncRef.current;
    if (prev === null) {
      prevThemeSyncRef.current = {
        isDarkMode,
        designSystem: theme.designSystem,
        canvasBg: nextColors.canvasBg,
        ink: nextColors.ink,
      };
      return;
    }
    if (
      prev.isDarkMode === isDarkMode &&
      prev.designSystem === theme.designSystem &&
      prev.canvasBg === nextColors.canvasBg &&
      prev.ink === nextColors.ink
    ) {
      return;
    }
    prevThemeSyncRef.current = {
      isDarkMode,
      designSystem: theme.designSystem,
      canvasBg: nextColors.canvasBg,
      ink: nextColors.ink,
    };

    const normalized = normalizeSceneForTrueColor({
      elements: [...excalidrawAPI.getSceneElements()],
      appState: excalidrawAPI.getAppState(),
      files: excalidrawAPI.getFiles(),
      isDarkMode,
      targetBg: nextColors.canvasBg,
      targetInk: nextColors.ink,
      previousBg: prev.canvasBg,
      previousInk: prev.ink,
    });

    if (normalized.appState.viewBackgroundColor) {
      setCanvasBgColor(normalized.appState.viewBackgroundColor);
    }

    excalidrawAPI.updateScene({
      elements: normalized.elements,
      appState: {
        theme: 'light',
        viewBackgroundColor: normalized.appState.viewBackgroundColor,
        currentItemStrokeColor: normalized.appState.currentItemStrokeColor,
      },
      captureUpdate: CaptureUpdateAction.NEVER,
    });
  }, [isDarkMode, theme, excalidrawAPI]);

  // Remote sync updates: cleanly reconcile external remote updates while suppressing local save echoes
  useEffect(() => {
    if (!excalidrawAPI || !scratchpad?.version) return;

    // 1. Suppress local echoes: if this version was originated locally by this client session, NEVER overwrite scene
    if (localSavedVersionRef?.current && scratchpad.version <= localSavedVersionRef.current) {
      currentVersionRef.current = Math.max(currentVersionRef.current, scratchpad.version);
      return;
    }

    // 2. Genuine external remote update arrived!
    if (scratchpad.version > currentVersionRef.current) {
      currentVersionRef.current = scratchpad.version;
      const parsed = parseInitialData(scratchpad, isDarkMode, themeColors);

      const currentElements = excalidrawAPI.getSceneElements();
      const currentAppState = excalidrawAPI.getAppState();

      // Safely reconcile remote elements with active local elements without destroying unsaved work
      const reconciledElements = reconcileElements(
        currentElements as any,
        parsed.elements as any,
        currentAppState
      );

      const incomingFingerprint = computeSceneFingerprint(
        reconciledElements,
        parsed.files,
        parsed.appState?.viewBackgroundColor
      );

      // Avoid unnecessary re-rendering if identical
      if (incomingFingerprint === lastSavedFingerprintRef.current) {
        return;
      }

      lastSavedFingerprintRef.current = incomingFingerprint;
      if (reconciledElements.some((el: any) => el && !el.isDeleted)) {
        hadNonEmptySceneRef.current = true;
      }
      if (parsed.appState?.viewBackgroundColor) {
        setCanvasBgColor(parsed.appState.viewBackgroundColor);
      }
      excalidrawAPI.updateScene({
        elements: reconciledElements,
        appState: {
          ...currentAppState,
          theme: 'light',
          viewBackgroundColor: parsed.appState?.viewBackgroundColor ?? currentAppState.viewBackgroundColor,
        },
        captureUpdate: CaptureUpdateAction.NEVER,
      });

      if (parsed.files && Object.keys(parsed.files).length > 0) {
        for (const [fId, fileObj] of Object.entries(parsed.files)) {
          const url = (fileObj as { dataURL?: unknown })?.dataURL;
          if (typeof url === 'string' && !url.startsWith('blob:') && !url.startsWith('data:image/')) {
            canonicalFileUrlsRef.current[fId] = toCanonicalMediaUrl(url);
          }
        }
        excalidrawAPI.addFiles(Object.values(parsed.files) as any);
      }
    }
  }, [scratchpad?.version, excalidrawAPI, isDarkMode, themeColors, localSavedVersionRef]);

  const buildCanonicalPayload = useCallback((): ScratchpadData | null => {
    const rawElements = excalidrawAPI
      ? excalidrawAPI.getSceneElements()
      : latestSceneSnapshotRef.current?.elements;
    const appState = excalidrawAPI
      ? excalidrawAPI.getAppState()
      : latestSceneSnapshotRef.current?.appState;
    const rawFiles = excalidrawAPI
      ? excalidrawAPI.getFiles()
      : latestSceneSnapshotRef.current?.files;

    if (!rawElements || !appState) return null;

    if (
      shouldBlockEmptyOverwrite({
        hadNonEmptyScene: hadNonEmptySceneRef.current,
        hasUserInteracted: hasUserInteractedRef.current,
        nextElements: rawElements,
      })
    ) {
      return null;
    }

    const elements = rawElements.map((el: any) =>
      el &&
      el.type === 'image' &&
      el.status === 'pending' &&
      el.fileId &&
      canonicalFileUrlsRef.current[el.fileId]
        ? { ...el, status: 'saved' }
        : el
    );

    const sanitizedFiles = sanitizeFilesForPersistence(rawFiles, canonicalFileUrlsRef.current);

    return {
      elements,
      appState: {
        viewBackgroundColor: appState.viewBackgroundColor,
        zoom: appState.zoom,
        scrollX: appState.scrollX,
        scrollY: appState.scrollY,
      },
      files: sanitizedFiles,
    };
  }, [excalidrawAPI]);

  const scheduleCanonicalSave = useCallback(() => {
    if (dirtySaveTimerRef.current) {
      clearTimeout(dirtySaveTimerRef.current);
      dirtySaveTimerRef.current = null;
    }
    hasDirtySceneRef.current = false;

    const payload = buildCanonicalPayload();
    if (!payload) return;

    const fingerprint = computeSceneFingerprint(
      payload.elements as readonly any[],
      payload.files,
      payload.appState?.viewBackgroundColor as string | undefined
    );
    if (fingerprint === lastSavedFingerprintRef.current) {
      return;
    }

    lastSavedFingerprintRef.current = fingerprint;
    saveDebounced(payload);
  }, [buildCanonicalPayload, saveDebounced]);

  // Register unmount/workspace-switch flush provider so coalesced edits and in-flight
  // image uploads are finalized before saving when closing or switching workspaces.
  useEffect(() => {
    registerPendingFlushProvider(async () => {
      if (dirtySaveTimerRef.current) {
        clearTimeout(dirtySaveTimerRef.current);
        dirtySaveTimerRef.current = null;
      }
      const hadDirty = hasDirtySceneRef.current;
      const hasPendingUploads = pendingUploadPromisesRef.current.size > 0;
      if (!hadDirty && !hasPendingUploads) {
        return null;
      }
      if (hasPendingUploads) {
        await Promise.race([
          Promise.allSettled([...pendingUploadPromisesRef.current]),
          new Promise((resolve) => setTimeout(resolve, UNMOUNT_UPLOAD_WAIT_MS)),
        ]);
      }
      hasDirtySceneRef.current = false;
      return buildCanonicalPayload();
    });

    return () => {
      registerPendingFlushProvider(null);
    };
  }, [registerPendingFlushProvider, buildCanonicalPayload]);

  const trackUploadPromise = useCallback((promise: Promise<unknown>) => {
    pendingUploadPromisesRef.current.add(promise);
    promise.finally(() => {
      pendingUploadPromisesRef.current.delete(promise);
    });
  }, []);

  const handleFilePersisted = useCallback(
    (fileId: string, mimeType: string, urls: PersistedMediaUrls) => {
      canonicalFileUrlsRef.current[fileId] = urls.canonicalUrl;
      if (excalidrawAPI) {
        // Excalidraw addFiles skips existing IDs, so update runtime cache cleanly if missing
        excalidrawAPI.addFiles([
          {
            id: fileId as any,
            dataURL: urls.displayUrl as any,
            mimeType: (mimeType || 'image/png') as any,
            created: Date.now(),
          },
        ]);
      }
      scheduleCanonicalSave();
    },
    [excalidrawAPI, scheduleCanonicalSave]
  );

  // Handle drawing changes cleanly with an O(1) hot-path guard and 250ms coalescing
  // so 60-120fps pointer moves/pans/zooms never compute fingerprints or clone files per frame.
  const handleChange = useCallback(
    (elements: readonly any[], appState: AppState, files: BinaryFiles) => {
      if (
        shouldBlockEmptyOverwrite({
          hadNonEmptyScene: hadNonEmptySceneRef.current,
          hasUserInteracted: hasUserInteractedRef.current,
          nextElements: elements,
        })
      ) {
        return;
      }

      if (elements.some((el) => el && !el.isDeleted)) {
        hadNonEmptySceneRef.current = true;
      }

      // Scan for newly added raw base64 images only when `files` reference changes
      if (files && excalidrawAPI && files !== lastScannedFilesRef.current) {
        lastScannedFilesRef.current = files;
        for (const [fId, fileObj] of Object.entries(files)) {
          const dataUrl = (fileObj as any)?.dataURL;
          const mimeType = ((fileObj as any)?.mimeType as string) || 'image/png';
          if (
            typeof dataUrl === 'string' &&
            dataUrl.startsWith('data:image/') &&
            !convertedBase64FilesRef.current.has(fId)
          ) {
            convertedBase64FilesRef.current.add(fId);
            const uploadPromise = processBase64DataUrl(
              dataUrl,
              `image_${fId}.png`,
              (urls) => handleFilePersisted(fId, mimeType, urls),
              fId
            );
            trackUploadPromise(uploadPromise);
          }
        }
      }

      const sceneVersion = getSceneVersion(elements as any);
      const prevSummary = lastCheckedSummaryRef.current;
      if (
        prevSummary &&
        prevSummary.sceneVersion === sceneVersion &&
        prevSummary.elementCount === elements.length &&
        prevSummary.bgColor === appState.viewBackgroundColor &&
        prevSummary.filesRef === files
      ) {
        return;
      }

      lastCheckedSummaryRef.current = {
        sceneVersion,
        elementCount: elements.length,
        bgColor: appState.viewBackgroundColor,
        filesRef: files,
      };
      latestSceneSnapshotRef.current = { elements, appState, files };
      hasDirtySceneRef.current = true;
      if (appState.viewBackgroundColor) {
        setCanvasBgColor((prev) =>
          prev === appState.viewBackgroundColor ? prev : appState.viewBackgroundColor
        );
      }

      if (dirtySaveTimerRef.current) {
        clearTimeout(dirtySaveTimerRef.current);
      }
      dirtySaveTimerRef.current = setTimeout(() => {
        dirtySaveTimerRef.current = null;
        scheduleCanonicalSave();
      }, DIRTY_COALESCE_MS);
    },
    [excalidrawAPI, processBase64DataUrl, handleFilePersisted, trackUploadPromise, scheduleCanonicalSave]
  );

  const handleSelectCanvasBg = useCallback(
    (color: string) => {
      if (!excalidrawAPI) return;
      hasUserInteractedRef.current = true;
      setCanvasBgColor(color);
      excalidrawAPI.updateScene({
        appState: { viewBackgroundColor: color },
        captureUpdate: CaptureUpdateAction.IMMEDIATELY,
      });
    },
    [excalidrawAPI]
  );

  const insertImageFilesAt = useCallback(
    async (
      imageFiles: File[],
      targetClientPoint?: { clientX: number; clientY: number } | null
    ) => {
      if (!excalidrawAPI || imageFiles.length === 0) return;

      const appState = excalidrawAPI.getAppState();
      const targetScene = resolveTargetScenePoint(
        appState,
        canvasWrapperRef.current,
        targetClientPoint
      );

      const newElements: any[] = [];
      const newFiles: any[] = [];

      for (let idx = 0; idx < imageFiles.length; idx++) {
        const file = imageFiles[idx];
        const fileId = generateElementId('img');
        const mimeType = file.type || 'image/png';
        const [{ width, height }, result] = await Promise.all([
          getImageDisplayDimensions(file),
          processImageFile(
            file,
            (urls) => handleFilePersisted(fileId, mimeType, urls),
            fileId
          ),
        ]);

        if (result.dataUrl.startsWith('blob:')) {
          blobUrlsToRevokeRef.current.add(result.dataUrl);
        }
        trackUploadPromise(result.permanentUrlPromise);

        newFiles.push({
          id: result.fileId as any,
          dataURL: result.dataUrl as any,
          mimeType: result.mimeType as any,
          created: Date.now(),
        });

        const imgEl = buildValidImageElement({
          fileId: result.fileId,
          x: targetScene.x - width / 2 + idx * 24,
          y: targetScene.y - height / 2 + idx * 24,
          width,
          height,
        });
        if (imgEl) {
          newElements.push(imgEl);
        }
      }

      if (newFiles.length > 0) {
        excalidrawAPI.addFiles(newFiles);
      }
      if (newElements.length > 0) {
        excalidrawAPI.updateScene({
          elements: [...excalidrawAPI.getSceneElements(), ...newElements],
          appState: {
            selectedElementIds: Object.fromEntries(newElements.map((el) => [el.id, true])),
          },
          captureUpdate: CaptureUpdateAction.IMMEDIATELY,
        });
      }
    },
    [excalidrawAPI, processImageFile, handleFilePersisted, trackUploadPromise]
  );

  // Intercept clipboard paste at window capture phase BEFORE Excalidraw's own document listener
  // so both external Excalidraw boards and OS images insert reliably at the right scene coords.
  useEffect(() => {
    const isEditableElement = (el: EventTarget | null): boolean => {
      if (!(el instanceof Node)) return false;
      const htmlEl = el instanceof HTMLElement ? el : el.parentElement;
      if (!htmlEl) return false;
      if (
        htmlEl.tagName === 'INPUT' ||
        htmlEl.tagName === 'TEXTAREA' ||
        htmlEl.tagName === 'SELECT' ||
        htmlEl.isContentEditable
      ) {
        return true;
      }
      return Boolean(htmlEl.closest('[contenteditable="true"]'));
    };

    const extractClipboardImagesSync = (clipboardData: DataTransfer | null): File[] => {
      if (!clipboardData) return [];
      const collected: File[] = [];
      const items = clipboardData.items;
      if (items && items.length > 0) {
        for (let i = 0; i < items.length; i++) {
          if (items[i].type.startsWith('image/')) {
            const f = items[i].getAsFile();
            if (f) collected.push(f);
          }
        }
      }
      if (collected.length === 0 && clipboardData.files && clipboardData.files.length > 0) {
        for (let i = 0; i < clipboardData.files.length; i++) {
          const f = clipboardData.files[i];
          if (f && f.type.startsWith('image/')) {
            collected.push(f);
          }
        }
      }
      return collected;
    };

    const handleWindowPasteCapture = async (e: ClipboardEvent) => {
      const container = containerRef.current;
      if (!container || !excalidrawAPI) return;

      const target = e.target;
      const activeEl = document.activeElement;

      // Always let native text/rich paste work inside any input/textarea/contenteditable,
      // including Excalidraw's own inline text editor textarea.
      if (isEditableElement(target) || isEditableElement(activeEl)) {
        return;
      }

      const isInsideCanvas = Boolean(
        (target instanceof Node && container.contains(target)) ||
          (activeEl instanceof Node && container.contains(activeEl)) ||
          lastInteractedInsideRef.current
      );
      if (!isInsideCanvas) return;

      // Case 1: Pasted Excalidraw JSON clipboard (vector-only or image-bearing, e.g. from excalidraw.com)
      const excalidrawClipboard = parseExcalidrawClipboardPayload(e.clipboardData);
      if (excalidrawClipboard) {
        e.preventDefault();
        e.stopImmediatePropagation();
        hasUserInteractedRef.current = true;

        // Capture raw clipboard text synchronously before any async image processing so
        // internal MindSpace -> MindSpace pastes can restore original True-Color strokes losslessly.
        const rawClipboardText =
          e.clipboardData?.getData('excalidraw/clipboard') ||
          e.clipboardData?.getData('excalidraw-api/clipboard') ||
          e.clipboardData?.getData('text/plain');
        const internalOriginalElements = restoreInternalMindSpaceElementsIfMatched(rawClipboardText);
        const sourceElements = internalOriginalElements ?? excalidrawClipboard.elements;

        const fileIdMap = new Map<string, string>();
        const optimisticFiles: any[] = [];

        if (excalidrawClipboard.files && typeof excalidrawClipboard.files === 'object') {
          for (const [origFileId, fileObj] of Object.entries(excalidrawClipboard.files)) {
            if (!fileObj || typeof fileObj !== 'object') continue;
            const rawUrl = (fileObj as { dataURL?: unknown }).dataURL;
            const mimeType = (fileObj as { mimeType?: string }).mimeType || 'image/png';

            if (typeof rawUrl === 'string' && rawUrl.startsWith('data:image/')) {
              const newFileId = generateElementId('img');
              fileIdMap.set(origFileId, newFileId);
              const file = dataUrlToFile(rawUrl, `pasted_${newFileId}.png`);
              if (!file) continue;

              const optimisticResult = await processImageFile(
                file,
                (urls) => handleFilePersisted(newFileId, mimeType, urls),
                newFileId
              );
              if (optimisticResult.dataUrl.startsWith('blob:')) {
                blobUrlsToRevokeRef.current.add(optimisticResult.dataUrl);
              }
              trackUploadPromise(optimisticResult.permanentUrlPromise);

              optimisticFiles.push({
                id: newFileId,
                dataURL: optimisticResult.dataUrl,
                mimeType,
                created: Date.now(),
              });
            } else if (typeof rawUrl === 'string' && rawUrl.length > 0) {
              const canonical = toCanonicalMediaUrl(rawUrl);
              canonicalFileUrlsRef.current[origFileId] = canonical;
              const displayUrl = resolveMediaUrl({ url: canonical }) || rawUrl;
              optimisticFiles.push({
                ...fileObj,
                id: origFileId,
                dataURL: displayUrl,
              });
            }
          }
        }

        if (optimisticFiles.length > 0) {
          excalidrawAPI.addFiles(optimisticFiles);
        }

        const appState = excalidrawAPI.getAppState();
        const targetScene = resolveTargetScenePoint(
          appState,
          canvasWrapperRef.current,
          lastCanvasPointerRef.current
        );
        const { offsetX, offsetY } = computeExcalidrawClipboardOffset(
          sourceElements,
          targetScene
        );

        const cloned = cloneExcalidrawElementsForPaste(sourceElements, {
          offsetX,
          offsetY,
          fileIdMap,
        });
        const restoredPasted = restoreElements(cloned as any, null, { repairBindings: true });

        if (restoredPasted.length > 0) {
          excalidrawAPI.updateScene({
            elements: [...excalidrawAPI.getSceneElements(), ...restoredPasted],
            appState: {
              selectedElementIds: Object.fromEntries(restoredPasted.map((el) => [el.id, true])),
            },
            captureUpdate: CaptureUpdateAction.IMMEDIATELY,
          });
        }
        return;
      }

      // Case 2: Raw OS clipboard image file(s) — MUST extract synchronously before awaiting
      const imageFiles = extractClipboardImagesSync(e.clipboardData);
      if (imageFiles.length === 0) return;

      e.preventDefault();
      e.stopImmediatePropagation();
      hasUserInteractedRef.current = true;

      await insertImageFilesAt(imageFiles, lastCanvasPointerRef.current);
    };

    window.addEventListener('paste', handleWindowPasteCapture, { capture: true });
    return () => {
      window.removeEventListener('paste', handleWindowPasteCapture, { capture: true });
    };
  }, [excalidrawAPI, processImageFile, handleFilePersisted, trackUploadPromise, insertImageFilesAt]);

  // Materialize non-portable image URLs (`saveme-media://`, `blob:`, local API URLs) into
  // self-contained `data:image/...` strings whenever Excalidraw writes clipboard JSON
  // (covers Ctrl+C, Ctrl+X, and right-click Context Menu Copy/Cut uniformly).
  useEffect(() => {
    const clipboard = typeof navigator !== 'undefined' ? navigator.clipboard : undefined;
    const cache = sharedCopyDataUrlCache;

    const copyTextFallback = (text: string): boolean => {
      if (typeof document === 'undefined' || !document.body) return false;
      const textarea = document.createElement('textarea');
      textarea.value = text;
      textarea.setAttribute('readonly', '');
      textarea.style.position = 'fixed';
      textarea.style.left = '-9999px';
      textarea.style.opacity = '0';
      document.body.appendChild(textarea);
      textarea.select();
      let ok = false;
      try {
        ok = document.execCommand('copy');
      } catch {
        ok = false;
      } finally {
        document.body.removeChild(textarea);
      }
      return ok;
    };

    if (!clipboard || typeof clipboard.writeText !== 'function') {
      return undefined;
    }

    const originalWriteTextRef = clipboard.writeText.bind(clipboard);
    let handler: (text: string) => Promise<void>;
    const getBaseWriteText = () => clipboardPatchState?.originalWriteText ?? originalWriteTextRef;

    handler = (text: string): Promise<void> => {
      const baseWriteText = getBaseWriteText();
      // Synchronous zero-overhead fast-path for all non-Excalidraw clipboard writes
      if (
        typeof text !== 'string' ||
        !text.startsWith('{') ||
        (!text.includes('excalidraw/clipboard') && !text.includes('excalidraw-api/clipboard'))
      ) {
        return baseWriteText(text);
      }

      return (async () => {
        // Read live document theme so multi-instance mounts never apply another instance's stale dark-mode ref
        const isDarkMode =
          typeof document !== 'undefined'
            ? document.documentElement.classList.contains('dark')
            : isDarkModeRef.current;
        const hydrated = await hydrateClipboardPayloadForExport(text, {
          cache,
          isDarkMode,
        });
        if (!hydrated) {
          return baseWriteText(text);
        }

        if (hydrated.colorsNormalized && hydrated.originalElements) {
          recordInternalMindSpaceClipboard(hydrated.json, hydrated.originalElements);
        }

        if (hydrated.budgetExceeded) {
          toastStore.addToast({
            type: 'info',
            title: 'Clipboard image size limit reached',
            message:
              'Some oversized images could not be embedded because the selection exceeded 30 MB.',
          });
        } else if (hydrated.failedCount > 0) {
          toastStore.addToast({
            type: 'info',
            title: 'Some images could not be embedded',
            message: `${hydrated.failedCount} image(s) could not be read for external paste.`,
          });
        }

        try {
          await baseWriteText(hydrated.json);
        } catch (err) {
          if (!copyTextFallback(hydrated.json)) {
            throw err;
          }
        }
      })();
    };

    if (clipboardPatchState && clipboardPatchState.clipboard !== clipboard) {
      restoreClipboardPatch(clipboardPatchState);
      clipboardPatchState = null;
    }

    if (!clipboardPatchState) {
      const originalWriteText = clipboard.writeText.bind(clipboard);
      const ownDescriptor = Object.getOwnPropertyDescriptor(clipboard, 'writeText');
      const wrappedWriteText = (text: string): Promise<void> => {
        const handlers = clipboardPatchState?.handlers;
        const active = handlers && handlers.length > 0 ? handlers[handlers.length - 1] : null;
        if (active) {
          return active(text);
        }
        return originalWriteText(text);
      };

      try {
        Object.defineProperty(clipboard, 'writeText', {
          value: wrappedWriteText,
          configurable: true,
          writable: true,
        });
        clipboardPatchState = {
          clipboard,
          originalWriteText,
          ownDescriptor,
          handlers: [handler],
        };
      } catch {
        // Ignore non-configurable clipboard implementations
      }
    } else {
      clipboardPatchState.handlers.push(handler);
    }

    return () => {
      if (clipboardPatchState && clipboardPatchState.clipboard === clipboard) {
        const idx = clipboardPatchState.handlers.indexOf(handler);
        if (idx !== -1) {
          clipboardPatchState.handlers.splice(idx, 1);
        }
        if (clipboardPatchState.handlers.length === 0) {
          const state = clipboardPatchState;
          clipboardPatchState = null;
          restoreClipboardPatch(state);
          clearInternalMindSpaceClipboard();
          cache.clear();
        }
      }
    };
  }, []);

  // Handle dropping resources from MindSpace Explorer or OS onto the canvas
  const handleDrop = useCallback(
    async (e: React.DragEvent) => {
      if (!excalidrawAPI) return;
      const dropPoint = { clientX: e.clientX, clientY: e.clientY };

      // Check for native file drops (supports multiple images at once)
      const droppedFiles = e.dataTransfer.files ? Array.from(e.dataTransfer.files) : [];
      const droppedImages = droppedFiles.filter((f) => f.type.startsWith('image/'));
      if (droppedImages.length > 0) {
        e.preventDefault();
        e.stopPropagation();
        await insertImageFilesAt(droppedImages, dropPoint);
        return;
      }

      // Check for MindSpace internal batch/resource drag
      const batch = decodeBatchDragData(e);
      if (batch && (batch.resourceIds.length > 0 || batch.folderIds.length > 0)) {
        e.preventDefault();
        e.stopPropagation();

        const appState = excalidrawAPI.getAppState();
        const dropScene = resolveTargetScenePoint(appState, canvasWrapperRef.current, dropPoint);
        const sceneX = dropScene.x;
        let sceneY = dropScene.y;

        // Fetch details for dragged resources
        for (const resId of batch.resourceIds) {
          try {
            const res = await api.resources.get(resId);
            if (!res) continue;

            const isImage = res.type === 'IMAGE';
            const title = res.title || 'Saved Resource';

            if (isImage && res.url) {
              const fileId = `res_img_${res.id}`;
              const canonical = toCanonicalMediaUrl(res.url);
              canonicalFileUrlsRef.current[fileId] = canonical;
              const displayUrl = resolveMediaUrl({ url: canonical }) || res.url;

              excalidrawAPI.addFiles([
                {
                  id: fileId as any,
                  dataURL: displayUrl as any,
                  mimeType: (res.mimeType as any) || 'image/png',
                  created: Date.now(),
                },
              ]);

              const imgEl = buildValidImageElement({
                fileId,
                x: sceneX,
                y: sceneY,
                width: 280,
                height: 180,
              });

              if (imgEl) {
                excalidrawAPI.updateScene({
                  elements: [...excalidrawAPI.getSceneElements(), imgEl],
                  captureUpdate: CaptureUpdateAction.IMMEDIATELY,
                });
              }
            } else {
              // Create visual card node
              const cardId = `card_${res.id}_${Date.now()}`;
              const textId = `text_${res.id}_${Date.now()}`;

              const cardWidth = 260;
              const cardHeight = 80;
              const rootStyle =
                typeof window !== 'undefined'
                  ? window.getComputedStyle(document.documentElement)
                  : null;
              const cardBg =
                rootStyle?.getPropertyValue('--surface').trim() ||
                themeColors.secondaryBg ||
                (isDarkMode ? '#1e293b' : '#f8fafc');
              const cardBorder =
                rootStyle?.getPropertyValue('--border').trim() ||
                (isDarkMode ? '#475569' : '#cbd5e1');
              const cardInk = themeColors.ink || (isDarkMode ? '#f8fafc' : '#0f172a');

              const restoredCardElements = restoreElements(
                [
                  {
                    id: cardId,
                    type: 'rectangle',
                    x: sceneX,
                    y: sceneY,
                    width: cardWidth,
                    height: cardHeight,
                    backgroundColor: cardBg,
                    strokeColor: cardBorder.startsWith('#') ? cardBorder : isDarkMode ? '#475569' : '#cbd5e1',
                    fillStyle: 'solid',
                    strokeWidth: 1.5,
                    roughness: 1,
                    roundness: { type: 3 },
                    link: res.url || null,
                    boundElements: [{ id: textId, type: 'text' }],
                  } as any,
                  {
                    id: textId,
                    type: 'text',
                    x: sceneX + 16,
                    y: sceneY + 16,
                    width: cardWidth - 32,
                    height: 48,
                    text: `${title}\n${res.domain ? `(${res.domain})` : ''}`,
                    fontSize: 14,
                    fontFamily: 1,
                    textAlign: 'left',
                    verticalAlign: 'top',
                    containerId: cardId,
                    backgroundColor: 'transparent',
                    strokeColor: cardInk,
                  } as any,
                ],
                null,
                { repairBindings: true }
              );

              if (restoredCardElements.length > 0) {
                excalidrawAPI.updateScene({
                  elements: [...excalidrawAPI.getSceneElements(), ...restoredCardElements],
                  captureUpdate: CaptureUpdateAction.IMMEDIATELY,
                });
              }
            }

            sceneY += 100;
          } catch (err) {
            console.error('[ExcalidrawLazy] Error inserting dragged resource:', err);
          }
        }
      }
    },
    [excalidrawAPI, isDarkMode, themeColors, insertImageFilesAt]
  );

  return (
    <div
      ref={containerRef}
      onDragOver={(e) => {
        e.preventDefault();
        e.dataTransfer.dropEffect = 'copy';
      }}
      onDrop={(e) => {
        hasUserInteractedRef.current = true;
        handleDrop(e);
      }}
      className="relative w-full h-full flex flex-col overflow-hidden bg-transparent"
    >
      {/* MindSpace Whiteboard Control Bar */}
      <div className="flex h-12 shrink-0 items-center justify-between px-4 bg-[var(--scrim)] backdrop-blur-[9px] border-b border-[var(--border-subtle)] z-20 select-none">
        <div className="flex items-center gap-2 min-w-0">
          <div className="p-1.5 rounded-[var(--theme-radius-control)] border border-[var(--border)] bg-[var(--primary-soft)] text-[var(--primary)]">
            <Sparkles className="w-3.5 h-3.5" />
          </div>
          <span className="font-mono text-xs font-semibold text-[var(--text-primary)] tracking-tight truncate">
            {whiteboardTitle}
          </span>

          {/* Sync / Save indicator */}
          <div className="flex items-center gap-1.5 ml-2 px-2 py-0.5 rounded-[var(--theme-radius-badge)] font-mono text-[10.5px] font-medium border border-[var(--border)] bg-[var(--surface-well)] shrink-0">
            {isSaving ? (
              <>
                <Loader2 className="w-3 h-3 text-amber-500 animate-spin" />
                <span className="text-amber-500">Saving...</span>
              </>
            ) : (
              <>
                <Check className="w-3 h-3 text-[var(--primary)]" />
                <span className="text-[var(--text-muted)]">
                  {lastSavedAt ? 'Saved' : 'Ready'}
                </span>
              </>
            )}
          </div>
        </div>

        {/* Action Controls */}
        <div className="flex items-center gap-1 shrink-0">
          {onToggleExpand && (
            <button
              type="button"
              onClick={onToggleExpand}
              className="p-1.5 rounded-[var(--theme-radius-control)] text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--surface-hover)] transition-colors"
              title={isExpanded ? 'Collapse split view' : 'Expand to full width'}
            >
              {isExpanded ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
            </button>
          )}

          {isSplitView && onClose && (
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 rounded-[var(--theme-radius-control)] text-[var(--text-muted)] hover:text-red-500 hover:bg-red-500/10 transition-colors"
              title="Close Whiteboard (Ctrl+Shift+E)"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>

      {/* Excalidraw Canvas Mount Point (True-Color: always theme="light" internally to avoid invert(93%) image washout) */}
      <div
        ref={canvasWrapperRef}
        onPointerMove={(e) => {
          lastCanvasPointerRef.current = { clientX: e.clientX, clientY: e.clientY };
        }}
        onPointerLeave={() => {
          lastCanvasPointerRef.current = null;
        }}
        className={`relative flex-1 w-full h-full excalidraw-themed ${
          isDarkMode ? 'excalidraw-truecolor-dark' : ''
        }`}
      >
        <Excalidraw
          excalidrawAPI={(api) => setExcalidrawAPI(api)}
          initialData={initialData}
          onChange={handleChange}
          theme="light"
          UIOptions={{
            canvasActions: {
              loadScene: false,
              saveToActiveFile: false,
              export: { saveFileToDisk: true },
              saveAsImage: true,
            },
          }}
        >
          <MainMenu>
            <MainMenu.DefaultItems.SaveAsImage />
            <MainMenu.DefaultItems.Export />
            <MainMenu.DefaultItems.ClearCanvas />
            <MainMenu.Separator />
            <MainMenu.ItemCustom>
              <div className="mt-2">
                <div
                  data-testid="canvas-background-label"
                  className="text-xs mb-2 text-[var(--popup-text-color)]"
                >
                  Canvas background
                </div>
                <div
                  data-testid="canvas-background-picker"
                  className="flex items-center gap-1.5 px-2.5"
                >
                  {canvasBgPicks.map(({ color, label }) => {
                    const isActive =
                      canvasBgColor.trim().toLowerCase() === color.toLowerCase();
                    return (
                      <button
                        key={color}
                        type="button"
                        title={label}
                        aria-label={label}
                        aria-pressed={isActive}
                        onClick={() => handleSelectCanvasBg(color)}
                        style={{ backgroundColor: color }}
                        className={`w-6 h-6 rounded-[var(--theme-radius-badge)] border border-[var(--border)] cursor-pointer transition-transform hover:scale-105 ${
                          isActive
                            ? 'ring-2 ring-[var(--primary)] ring-offset-1 ring-offset-[var(--popup-bg-color)]'
                            : ''
                        }`}
                      />
                    );
                  })}
                  <div
                    aria-hidden="true"
                    className="w-px h-5 mx-0.5 bg-[var(--default-border-color)]"
                  />
                  <label
                    title="Custom canvas background"
                    aria-label="Custom canvas background"
                    style={{ backgroundColor: canvasBgColor }}
                    className="relative w-6 h-6 rounded-[var(--theme-radius-badge)] border border-[var(--border)] cursor-pointer overflow-hidden hover:scale-105 transition-transform"
                  >
                    <input
                      type="color"
                      value={/^#[0-9a-f]{6}$/i.test(canvasBgColor) ? canvasBgColor : themeColors.canvasBg}
                      onChange={(e) => handleSelectCanvasBg(e.target.value)}
                      className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
                    />
                  </label>
                </div>
              </div>
            </MainMenu.ItemCustom>
          </MainMenu>
          <WelcomeScreen>
            <WelcomeScreen.Hints.MenuHint />
            <WelcomeScreen.Hints.ToolbarHint />
          </WelcomeScreen>
        </Excalidraw>
      </div>
    </div>
  );
}
