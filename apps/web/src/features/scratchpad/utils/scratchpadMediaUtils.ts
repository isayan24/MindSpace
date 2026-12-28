import type { BinaryFiles } from '@excalidraw/excalidraw/types';
import { resolveMediaUrl } from '../../../lib/media';

const MEDIA_OBJECT_PATH_REGEX = /\/api\/v1\/media\/objects\/([^/?#]+)\/file/;

export interface ExcalidrawClipboardPayload {
  type: 'excalidraw/clipboard' | 'excalidraw-api/clipboard';
  elements: any[];
  files?: Record<string, any>;
}

/**
 * Normalizes a display media URL back into a canonical, platform-independent
 * `saveme-media://<objectId>` URI for database & sync outbox persistence.
 */
export function toCanonicalMediaUrl(url: string): string {
  if (!url) return url;
  if (url.startsWith('saveme-media://')) return url;
  const match = url.match(MEDIA_OBJECT_PATH_REGEX);
  if (match && match[1]) {
    return `saveme-media://${match[1]}`;
  }
  return url;
}

/**
 * Hydrates persisted `scratchpad.files` entries into runtime-renderable URLs
 * (`saveme-media://` on Desktop, `/api/v1/media/objects/.../file` on Web).
 */
export function hydrateScratchpadFiles(files: BinaryFiles | undefined | null): BinaryFiles {
  if (!files || typeof files !== 'object') return {};
  const hydrated: BinaryFiles = {};

  for (const [fileId, fileObj] of Object.entries(files)) {
    if (!fileObj || typeof fileObj !== 'object') continue;
    const rawDataUrl = (fileObj as { dataURL?: unknown }).dataURL;
    if (typeof rawDataUrl === 'string' && rawDataUrl.length > 0) {
      const resolved = resolveMediaUrl({ url: rawDataUrl }) || rawDataUrl;
      hydrated[fileId] = {
        ...fileObj,
        dataURL: resolved as any,
      };
    } else {
      hydrated[fileId] = fileObj;
    }
  }

  return hydrated;
}

/**
 * Strips any ephemeral `blob:` URLs or raw `data:image/...` base64 strings before
 * persisting to SQLite / sync outbox / API. Resolved uploads are stored under their
 * canonical `saveme-media://<objectId>` URL.
 */
export function sanitizeFilesForPersistence(
  files: BinaryFiles | undefined | null,
  canonicalFileUrls: Record<string, string>
): BinaryFiles {
  if (!files || typeof files !== 'object') return {};
  const sanitized: BinaryFiles = {};

  for (const [fileId, fileObj] of Object.entries(files)) {
    if (!fileObj || typeof fileObj !== 'object') continue;
    const canonical = canonicalFileUrls[fileId];
    if (canonical) {
      sanitized[fileId] = {
        ...fileObj,
        dataURL: canonical as any,
      };
      continue;
    }

    const rawUrl = (fileObj as { dataURL?: unknown }).dataURL;
    if (typeof rawUrl !== 'string') continue;

    // Never allow ephemeral blob: or multi-MB base64 data:image/ URLs into sync outbox
    if (rawUrl.startsWith('blob:') || rawUrl.startsWith('data:image/')) {
      continue;
    }

    sanitized[fileId] = {
      ...fileObj,
      dataURL: toCanonicalMediaUrl(rawUrl) as any,
    };
  }

  return sanitized;
}

function generateFreshId(fallbackPrefix = 'el'): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `${fallbackPrefix}_${Date.now()}_${Math.random().toString(36).slice(2, 9)}`;
}

/**
 * Parses clipboard payloads copied from external Excalidraw boards (`excalidraw/clipboard`
 * or `excalidraw-api/clipboard`). When `requireImages` is true, returns null for vector-only
 * payloads so callers can distinguish image-bearing clips from pure vector clips.
 */
export function parseExcalidrawClipboardPayload(
  clipboardData: Pick<DataTransfer, 'getData'> | null | undefined,
  opts?: { requireImages?: boolean }
): ExcalidrawClipboardPayload | null {
  if (!clipboardData) return null;

  const candidates = [
    clipboardData.getData('excalidraw/clipboard'),
    clipboardData.getData('excalidraw-api/clipboard'),
    clipboardData.getData('text/plain'),
  ];

  for (const raw of candidates) {
    if (!raw) continue;
    const trimmed = raw.trim();
    if (!trimmed.startsWith('{')) continue;

    try {
      const parsed = JSON.parse(trimmed);
      if (
        parsed &&
        (parsed.type === 'excalidraw/clipboard' || parsed.type === 'excalidraw-api/clipboard') &&
        Array.isArray(parsed.elements)
      ) {
        if (opts?.requireImages) {
          const filesObj = parsed.files;
          const hasBase64Images =
            filesObj &&
            typeof filesObj === 'object' &&
            Object.values(filesObj).some(
              (f: any) => typeof f?.dataURL === 'string' && f.dataURL.startsWith('data:image/')
            );
          if (!hasBase64Images) continue;
        }
        return parsed as ExcalidrawClipboardPayload;
      }
    } catch {
      // Ignore non-JSON clipboard text
    }
  }

  return null;
}

/**
 * Parses clipboard payloads copied from external Excalidraw boards when they
 * include embedded `data:image/...` files. Returns null for non-Excalidraw or
 * vector-only clipboard data.
 */
export function parseExcalidrawClipboardWithImages(
  clipboardData: Pick<DataTransfer, 'getData'> | null | undefined
): ExcalidrawClipboardPayload | null {
  return parseExcalidrawClipboardPayload(clipboardData, { requireImages: true });
}

/**
 * Computes the translation offset needed to center a pasted element bounding box
 * onto a target scene coordinate.
 */
export function computeExcalidrawClipboardOffset(
  elements: readonly any[],
  targetSceneCenter: { x: number; y: number }
): { offsetX: number; offsetY: number } {
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;

  for (const el of elements) {
    if (!el || el.isDeleted) continue;
    if (typeof el.x === 'number' && typeof el.y === 'number') {
      const w = typeof el.width === 'number' ? el.width : 0;
      const h = typeof el.height === 'number' ? el.height : 0;
      minX = Math.min(minX, el.x);
      minY = Math.min(minY, el.y);
      maxX = Math.max(maxX, el.x + w);
      maxY = Math.max(maxY, el.y + h);
    }
  }

  if (!Number.isFinite(minX) || !Number.isFinite(minY)) {
    return { offsetX: 0, offsetY: 0 };
  }

  return {
    offsetX: targetSceneCenter.x - (minX + maxX) / 2,
    offsetY: targetSceneCenter.y - (minY + maxY) / 2,
  };
}

/**
 * Clones pasted Excalidraw elements with fresh IDs while consistently remapping
 * `groupIds`, `containerId`, `frameId`, `boundElements`, `startBinding`, `endBinding`,
 * and `fileId`, and ensuring safe color/scale defaults so Excalidraw's renderer
 * never receives `undefined` fields.
 */
export function cloneExcalidrawElementsForPaste(
  elements: readonly any[],
  params: {
    offsetX: number;
    offsetY: number;
    fileIdMap?: ReadonlyMap<string, string>;
  }
): any[] {
  const { offsetX, offsetY, fileIdMap } = params;
  const validElements = elements.filter(
    (el): el is Record<string, any> =>
      el != null && typeof el === 'object' && typeof el.type === 'string' && !el.isDeleted
  );

  const elementIdMap = new Map<string, string>();
  const groupIdMap = new Map<string, string>();

  for (const el of validElements) {
    const oldId = typeof el.id === 'string' && el.id ? el.id : generateFreshId('el');
    if (typeof el.id === 'string' && el.id) {
      elementIdMap.set(oldId, generateFreshId('el'));
    }
    if (Array.isArray(el.groupIds)) {
      for (const gid of el.groupIds) {
        if (typeof gid === 'string' && gid && !groupIdMap.has(gid)) {
          groupIdMap.set(gid, generateFreshId('grp'));
        }
      }
    }
  }

  return validElements.map((el) => {
    const nextId =
      typeof el.id === 'string' && el.id ? elementIdMap.get(el.id)! : generateFreshId('el');

    const nextGroupIds = Array.isArray(el.groupIds)
      ? el.groupIds
          .filter((gid): gid is string => typeof gid === 'string' && gid.length > 0)
          .map((gid) => groupIdMap.get(gid) ?? gid)
      : [];

    const nextContainerId =
      typeof el.containerId === 'string' && elementIdMap.has(el.containerId)
        ? elementIdMap.get(el.containerId)!
        : null;

    const nextFrameId =
      typeof el.frameId === 'string' && elementIdMap.has(el.frameId)
        ? elementIdMap.get(el.frameId)!
        : null;

    const nextBoundElements = Array.isArray(el.boundElements)
      ? el.boundElements
          .filter(
            (b: any) => b && typeof b.id === 'string' && elementIdMap.has(b.id)
          )
          .map((b: any) => ({ ...b, id: elementIdMap.get(b.id)! }))
      : null;

    const remapBinding = (binding: any) => {
      if (!binding || typeof binding !== 'object' || typeof binding.elementId !== 'string') {
        return null;
      }
      const mappedTarget = elementIdMap.get(binding.elementId);
      if (!mappedTarget) return null;
      return { ...binding, elementId: mappedTarget };
    };

    const nextFileId =
      el.fileId && fileIdMap?.has(el.fileId) ? fileIdMap.get(el.fileId)! : el.fileId;

    const base: Record<string, any> = {
      ...el,
      id: nextId,
      x: typeof el.x === 'number' ? el.x + offsetX : 0,
      y: typeof el.y === 'number' ? el.y + offsetY : 0,
      groupIds: nextGroupIds,
      containerId: nextContainerId,
      frameId: nextFrameId,
      boundElements: nextBoundElements,
      backgroundColor: typeof el.backgroundColor === 'string' ? el.backgroundColor : 'transparent',
      strokeColor: typeof el.strokeColor === 'string' ? el.strokeColor : LEGACY_DARK_INK,
      fillStyle: typeof el.fillStyle === 'string' ? el.fillStyle : 'solid',
    };

    if ('startBinding' in el) {
      base.startBinding = remapBinding(el.startBinding);
    }
    if ('endBinding' in el) {
      base.endBinding = remapBinding(el.endBinding);
    }
    if (el.type === 'image') {
      base.fileId = nextFileId;
      base.status = 'saved';
      base.scale = Array.isArray(el.scale) && el.scale.length === 2 ? el.scale : [1, 1];
      base.strokeColor = typeof el.strokeColor === 'string' ? el.strokeColor : 'transparent';
    }

    return base;
  });
}

/**
 * Converts a base64 `data:image/...` string into a browser `File` object.
 */
export function dataUrlToFile(dataUrl: string, filename = `pasted_${Date.now()}.png`): File | null {
  const matches = dataUrl.match(/^data:(image\/[a-zA-Z0-9.+-]+)(?:;[^,]*)?;base64,(.+)$/);
  if (!matches || matches.length < 3) return null;

  try {
    const mimeType = matches[1].toLowerCase();
    const base64Data = matches[2];
    const byteCharacters = atob(base64Data);
    const byteArrays = new Uint8Array(byteCharacters.length);
    for (let i = 0; i < byteCharacters.length; i++) {
      byteArrays[i] = byteCharacters.charCodeAt(i);
    }
    const blob = new Blob([byteArrays], { type: mimeType });
    return new File([blob], filename, { type: mimeType });
  } catch {
    return null;
  }
}

export const TRUECOLOR_DARK_BG = '#0d1117';
export const TRUECOLOR_DARK_INK = '#f0f6fc';
export const LEGACY_LIGHT_BG = '#ffffff';
export const LEGACY_DARK_INK = '#1e1e1e';

export const TRUECOLOR_DARK_CANVAS_PICKS = [
  { color: TRUECOLOR_DARK_BG, label: 'Default Dark' },
  { color: '#121212', label: 'Charcoal Dark' },
  { color: '#131a29', label: 'Dark Blue' },
  { color: '#1d1527', label: 'Dark Purple' },
  { color: '#261810', label: 'Dark Orange' },
] as const;

export interface WhiteboardThemeColors {
  canvasBg: string;
  ink: string;
  secondaryBg?: string;
}

export interface WhiteboardCanvasPick {
  color: string;
  label: string;
}

const THEME_MANAGED_LIGHT_BGS = new Set([
  '#ffffff',
  '#fff',
  '#f5f5f3',
  '#f9f2e8',
  '#f4ebe0',
]);

const THEME_MANAGED_DARK_BGS = new Set([
  '#0d1117',
  '#0b0b0b',
  '#28241f',
  '#211e1a',
]);

const THEME_LIGHT_INKS = new Set([
  '#f0f6fc',
  '#ededed',
  '#efe6d6',
  '#ffffff',
  '#fff',
]);

const THEME_DARK_NON_WHITE_INKS = new Set([
  '#f0f6fc',
  '#ededed',
  '#efe6d6',
]);

const THEME_DARK_INKS = new Set([
  '#1e1e1e',
  '#111111',
  '#1d1b18',
  '#000000',
  '#000',
]);

const TRUECOLOR_DARK_CANVAS_BG_SET = new Set([
  ...TRUECOLOR_DARK_CANVAS_PICKS.map((p) => p.color.toLowerCase()),
  ...THEME_MANAGED_DARK_BGS,
]);

export function resolveActiveWhiteboardColors(isDarkMode: boolean): WhiteboardThemeColors {
  if (typeof window !== 'undefined' && typeof document !== 'undefined') {
    const style = window.getComputedStyle(document.documentElement);
    const canvasBg =
      style.getPropertyValue('--whiteboard-canvas-bg').trim() ||
      style.getPropertyValue('--surface').trim() ||
      style.getPropertyValue('--background').trim();
    const ink =
      style.getPropertyValue('--whiteboard-ink').trim() ||
      style.getPropertyValue('--text-primary').trim();
    const secondaryBg =
      style.getPropertyValue('--background').trim() ||
      style.getPropertyValue('--surface-well').trim();
    if (canvasBg && ink) {
      return {
        canvasBg,
        ink,
        secondaryBg: secondaryBg || undefined,
      };
    }
  }
  return {
    canvasBg: isDarkMode ? TRUECOLOR_DARK_BG : LEGACY_LIGHT_BG,
    ink: isDarkMode ? TRUECOLOR_DARK_INK : LEGACY_DARK_INK,
  };
}

export function buildWhiteboardCanvasPicks(params: {
  isDarkMode: boolean;
  canvasBg: string;
  secondaryBg?: string;
}): WhiteboardCanvasPick[] {
  const candidates: WhiteboardCanvasPick[] = [
    { color: params.canvasBg, label: 'Active Theme Canvas' },
  ];

  if (params.secondaryBg) {
    candidates.push({ color: params.secondaryBg, label: 'Theme Surface Ring' });
  }

  if (params.isDarkMode) {
    candidates.push(
      { color: '#121212', label: 'Charcoal Dark' },
      { color: '#0b0b0b', label: 'Obsidian' },
      { color: '#131a29', label: 'Dark Blue' },
      { color: '#1d1527', label: 'Dark Purple' },
      { color: '#261810', label: 'Warm Umber' }
    );
  } else {
    candidates.push(
      { color: '#ffffff', label: 'Pure White' },
      { color: '#f8f9fa', label: 'Soft Neutral' },
      { color: '#f5faff', label: 'Soft Ice' },
      { color: '#fffce8', label: 'Warm Ivory' },
      { color: '#fdf8f6', label: 'Soft Rose' }
    );
  }

  const seen = new Set<string>();
  const deduped: WhiteboardCanvasPick[] = [];
  for (const item of candidates) {
    const key = item.color.trim().toLowerCase();
    if (!key || seen.has(key)) continue;
    seen.add(key);
    deduped.push({ color: item.color.trim(), label: item.label });
    if (deduped.length >= 6) break;
  }
  return deduped;
}

export function isTrueColorDarkCanvasBg(color: unknown): boolean {
  if (typeof color !== 'string') return false;
  return TRUECOLOR_DARK_CANVAS_BG_SET.has(color.trim().toLowerCase());
}

function isLegacyWhiteBg(bg: unknown): boolean {
  if (typeof bg !== 'string' || !bg.trim()) return true;
  return THEME_MANAGED_LIGHT_BGS.has(bg.trim().toLowerCase());
}

function isLegacyDarkInk(color: unknown): boolean {
  if (typeof color !== 'string') return false;
  return THEME_DARK_INKS.has(color.trim().toLowerCase());
}

function isTrueColorLightInk(color: unknown): boolean {
  if (typeof color !== 'string') return false;
  return THEME_LIGHT_INKS.has(color.trim().toLowerCase());
}

function isThemeDarkNonWhiteInk(color: unknown): boolean {
  if (typeof color !== 'string') return false;
  return THEME_DARK_NON_WHITE_INKS.has(color.trim().toLowerCase());
}

function isExportableLightStroke(color: unknown, includePureWhite: boolean): boolean {
  if (typeof color !== 'string') return false;
  const norm = color.trim().toLowerCase();
  if (THEME_DARK_NON_WHITE_INKS.has(norm)) return true;
  return includePureWhite && (norm === '#ffffff' || norm === '#fff');
}

function isTrueColorDarkBg(color: unknown): boolean {
  if (typeof color !== 'string') return false;
  return THEME_MANAGED_DARK_BGS.has(color.trim().toLowerCase());
}

/**
 * Normalizes MindSpace True-Color dark-mode ink/fill colors (`#f0f6fc`, `#ffffff`, `#0d1117`)
 * back to standard Excalidraw light-canonical values (`#1e1e1e`, `#ffffff`) on clipboard export
 * so `excalidraw.com` (in dark or light mode) renders outlines and text visibly.
 */
export function normalizeElementsForExternalExcalidrawExport(
  elements: readonly any[],
  isDarkMode = true
): { elements: any[]; changed: boolean } {
  let changed = false;
  const nextElements = elements.map((el) => {
    if (!el || typeof el !== 'object' || el.type === 'image') return el;
    let updated = el;
    if (isExportableLightStroke(el.strokeColor, isDarkMode)) {
      updated = { ...updated, strokeColor: LEGACY_DARK_INK };
      changed = true;
    }
    if (isTrueColorDarkBg(el.backgroundColor)) {
      updated = { ...updated, backgroundColor: LEGACY_LIGHT_BG };
      changed = true;
    }
    return updated;
  });

  return { elements: changed ? nextElements : [...elements], changed };
}

function recolorNonImageElements(
  elements: Record<string, any>[],
  matchesInk: (color: unknown) => boolean,
  targetInk: string
): Record<string, any>[] {
  return elements.map((el) => {
    if (el.type === 'image') return el;
    let updated = el;
    if (matchesInk(el.strokeColor)) {
      updated = { ...updated, strokeColor: targetInk };
    }
    if (matchesInk(el.backgroundColor)) {
      updated = { ...updated, backgroundColor: targetInk };
    }
    return updated;
  });
}

function normalizeHex(color: unknown): string {
  return typeof color === 'string' ? color.trim().toLowerCase() : '';
}

/**
 * Adapts persisted Excalidraw elements and appState for True-Color mode (which runs
 * Excalidraw with `theme="light"` internally so images never suffer `invert(93%)` washout).
 * - Filters out null/non-object entries and populates safe color/scale defaults so
 *   Excalidraw's `isTransparent(color)` and renderer never throw on partial elements.
 * - Upgrades image elements from `status: 'pending'` to `'saved'` when their file exists in `files`.
 * - Dynamically aligns theme-managed canvas backgrounds and default ink strokes with the active
 *   Design System's palette (e.g. Editorial `#0b0b0b`/`#ffffff`, Folio `#28241f`/`#f9f2e8`, or future themes),
 *   while preserving intentional custom user colors.
 */
export function normalizeSceneForTrueColor(params: {
  elements: any[];
  appState: Record<string, any>;
  files: BinaryFiles;
  isDarkMode: boolean;
  targetBg?: string;
  targetInk?: string;
  previousBg?: string;
  previousInk?: string;
}): { elements: any[]; appState: Record<string, any> } {
  const { elements, appState, files, isDarkMode } = params;
  const targetBg = params.targetBg?.trim() || (isDarkMode ? TRUECOLOR_DARK_BG : LEGACY_LIGHT_BG);
  const targetInk = params.targetInk?.trim() || (isDarkMode ? TRUECOLOR_DARK_INK : LEGACY_DARK_INK);
  const normPrevBg = normalizeHex(params.previousBg);
  const normPrevInk = normalizeHex(params.previousInk);
  const hasExplicitThemeTarget = Boolean(params.targetBg || params.previousBg);

  const nextAppState = { ...appState };

  let nextElements: Record<string, any>[] = elements
    .filter(
      (el): el is Record<string, any> =>
        el != null && typeof el === 'object' && typeof el.type === 'string'
    )
    .map((el) => {
      const nextBg = typeof el.backgroundColor === 'string' ? el.backgroundColor : 'transparent';
      const nextStroke =
        typeof el.strokeColor === 'string'
          ? el.strokeColor
          : el.type === 'image'
            ? 'transparent'
            : LEGACY_DARK_INK;
      const nextFill = typeof el.fillStyle === 'string' ? el.fillStyle : 'solid';

      const needsDefaults =
        nextBg !== el.backgroundColor ||
        nextStroke !== el.strokeColor ||
        nextFill !== el.fillStyle;

      if (el.type === 'image') {
        const nextStatus =
          el.status === 'pending' && el.fileId && files && files[el.fileId]
            ? 'saved'
            : el.status;
        const nextScale =
          Array.isArray(el.scale) && el.scale.length === 2 ? el.scale : [1, 1];
        if (needsDefaults || nextStatus !== el.status || nextScale !== el.scale) {
          return {
            ...el,
            backgroundColor: nextBg,
            strokeColor: nextStroke,
            fillStyle: nextFill,
            status: nextStatus,
            scale: nextScale,
          };
        }
        return el;
      }

      if (needsDefaults) {
        return {
          ...el,
          backgroundColor: nextBg,
          strokeColor: nextStroke,
          fillStyle: nextFill,
        };
      }
      return el;
    });

  const normBg = normalizeHex(nextAppState.viewBackgroundColor);
  const isPrevBgMatch = Boolean(normPrevBg && normBg === normPrevBg);
  const matchesPrevInk = (c: unknown) => Boolean(normPrevInk && normalizeHex(c) === normPrevInk);

  const applyCanvasAndInk = (matchInk: (c: unknown) => boolean) => {
    nextAppState.viewBackgroundColor = targetBg;
    if (!nextAppState.currentItemStrokeColor || matchInk(nextAppState.currentItemStrokeColor)) {
      nextAppState.currentItemStrokeColor = targetInk;
    }
    nextElements = recolorNonImageElements(nextElements, matchInk, targetInk);
  };

  if (isDarkMode) {
    const cameFromLight =
      isLegacyWhiteBg(nextAppState.viewBackgroundColor) ||
      (isPrevBgMatch && !isTrueColorDarkCanvasBg(normBg));

    if (cameFromLight) {
      applyCanvasAndInk((c) => isLegacyDarkInk(c) || matchesPrevInk(c));
    } else if (isPrevBgMatch || (hasExplicitThemeTarget && isTrueColorDarkBg(normBg))) {
      applyCanvasAndInk(
        (c) => isLegacyDarkInk(c) || isThemeDarkNonWhiteInk(c) || matchesPrevInk(c)
      );
    } else if (
      !nextAppState.currentItemStrokeColor ||
      isLegacyDarkInk(nextAppState.currentItemStrokeColor) ||
      (hasExplicitThemeTarget && isThemeDarkNonWhiteInk(nextAppState.currentItemStrokeColor)) ||
      matchesPrevInk(nextAppState.currentItemStrokeColor)
    ) {
      nextAppState.currentItemStrokeColor = targetInk;
    }
  } else {
    const cameFromDark =
      isTrueColorDarkCanvasBg(normBg) ||
      (isPrevBgMatch && !isLegacyWhiteBg(normBg));

    if (cameFromDark) {
      applyCanvasAndInk((c) => isTrueColorLightInk(c) || matchesPrevInk(c));
    } else if (!normBg || isPrevBgMatch || (hasExplicitThemeTarget && isLegacyWhiteBg(normBg))) {
      applyCanvasAndInk((c) => isLegacyDarkInk(c) || matchesPrevInk(c));
    }
  }

  // Internal Excalidraw theme stays 'light' so images render with 0% CSS filter distortion
  nextAppState.theme = 'light';

  return { elements: nextElements, appState: nextAppState };
}

/**
 * Prevents un-interacted programmatic mounts from wiping a previously populated board.
 */
export function shouldBlockEmptyOverwrite(params: {
  hadNonEmptyScene: boolean;
  hasUserInteracted: boolean;
  nextElements: readonly any[];
}): boolean {
  if (!params.hadNonEmptyScene || params.hasUserInteracted) return false;
  const activeCount = params.nextElements.filter((el) => el && !el.isDeleted).length;
  return activeCount === 0;
}

export const DEFAULT_CLIPBOARD_IMAGE_BUDGET_BYTES = 30 * 1024 * 1024; // 30 MiB
const DEFAULT_CACHE_MAX_ENTRIES = 25;
const DEFAULT_CACHE_MAX_BYTES = 25 * 1024 * 1024;
const CLIPBOARD_DOWNSCALE_MAX_EDGE = 1600;

/**
 * Bounded LRU cache mapping persisted/ephemeral file keys to portable `data:image/...` strings
 * so repeated copies of the same whiteboard images do not re-fetch or exhaust memory.
 */
export class BoundedDataUrlCache {
  private entries = new Map<string, { dataUrl: string; byteSize: number }>();
  private totalBytes = 0;

  constructor(
    private readonly maxEntries = DEFAULT_CACHE_MAX_ENTRIES,
    private readonly maxBytes = DEFAULT_CACHE_MAX_BYTES
  ) {}

  public get(key: string): string | undefined {
    const existing = this.entries.get(key);
    if (!existing) return undefined;
    // Refresh LRU recency
    this.entries.delete(key);
    this.entries.set(key, existing);
    return existing.dataUrl;
  }

  public set(key: string, dataUrl: string): void {
    const byteSize = estimateDataUrlByteSize(dataUrl);
    if (byteSize > this.maxBytes || this.maxEntries <= 0) return;

    const existing = this.entries.get(key);
    if (existing) {
      this.totalBytes -= existing.byteSize;
      this.entries.delete(key);
    }

    while (
      this.entries.size >= this.maxEntries ||
      (this.entries.size > 0 && this.totalBytes + byteSize > this.maxBytes)
    ) {
      const oldestKey = this.entries.keys().next().value;
      if (oldestKey === undefined) break;
      const oldest = this.entries.get(oldestKey);
      if (oldest) {
        this.totalBytes -= oldest.byteSize;
      }
      this.entries.delete(oldestKey);
    }

    this.entries.set(key, { dataUrl, byteSize });
    this.totalBytes += byteSize;
  }

  public clear(): void {
    this.entries.clear();
    this.totalBytes = 0;
  }

  public get size(): number {
    return this.entries.size;
  }

  public get bytes(): number {
    return this.totalBytes;
  }
}

export function isPortableDataUrl(url: unknown): url is string {
  return typeof url === 'string' && url.startsWith('data:image/');
}

export function hasNonPortableFiles(
  payload: Pick<ExcalidrawClipboardPayload, 'files'> | null | undefined
): boolean {
  const files = payload?.files;
  if (!files || typeof files !== 'object') return false;
  return Object.values(files).some((fileObj: any) => {
    const url = fileObj?.dataURL;
    return typeof url === 'string' && url.length > 0 && !isPortableDataUrl(url);
  });
}

function estimateDataUrlByteSize(dataUrl: string): number {
  const commaIdx = dataUrl.indexOf(',');
  if (commaIdx === -1) return dataUrl.length;
  const payload = dataUrl.slice(commaIdx + 1);
  return Math.floor((payload.length * 3) / 4);
}

function extractMimeFromDataUrl(dataUrl: string): string | null {
  const match = dataUrl.match(/^data:(image\/[a-zA-Z0-9.+-]+)[;,]/i);
  return match?.[1]?.toLowerCase() ?? null;
}

export async function defaultBlobToDataUrl(blob: Blob): Promise<string> {
  if (typeof FileReader !== 'undefined') {
    return new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => {
        if (typeof reader.result === 'string') {
          resolve(reader.result);
        } else {
          reject(new Error('FileReader produced non-string result'));
        }
      };
      reader.onerror = () => reject(reader.error || new Error('Failed to read image blob'));
      reader.readAsDataURL(blob);
    });
  }

  // Fallback for Node test environments without FileReader
  const buffer = await blob.arrayBuffer();
  const base64 = Buffer.from(buffer).toString('base64');
  const mime = blob.type || 'image/png';
  return `data:${mime};base64,${base64}`;
}

export async function defaultDownscaleImageBlob(
  blob: Blob,
  maxEdge = CLIPBOARD_DOWNSCALE_MAX_EDGE
): Promise<Blob> {
  if (!blob.type || blob.type === 'image/svg+xml' || typeof createImageBitmap !== 'function') {
    return blob;
  }

  try {
    const bitmap = await createImageBitmap(blob);
    const { width: origW, height: origH } = bitmap;
    if (!origW || !origH) {
      bitmap.close();
      return blob;
    }

    const scale = Math.min(1, maxEdge / origW, maxEdge / origH);
    const targetW = Math.max(1, Math.round(origW * scale));
    const targetH = Math.max(1, Math.round(origH * scale));

    let encoded: Blob | null = null;
    if (typeof OffscreenCanvas !== 'undefined') {
      const canvas = new OffscreenCanvas(targetW, targetH);
      const ctx = canvas.getContext('2d');
      if (ctx) {
        ctx.drawImage(bitmap, 0, 0, targetW, targetH);
        encoded = await canvas.convertToBlob({ type: 'image/webp', quality: 0.85 });
      }
    } else if (typeof document !== 'undefined') {
      const canvas = document.createElement('canvas');
      canvas.width = targetW;
      canvas.height = targetH;
      const ctx = canvas.getContext('2d');
      if (ctx) {
        ctx.drawImage(bitmap, 0, 0, targetW, targetH);
        encoded = await new Promise<Blob | null>((resolve) =>
          canvas.toBlob((out) => resolve(out), 'image/webp', 0.85)
        );
      }
    }
    bitmap.close();

    if (encoded && encoded.size > 0 && encoded.size < blob.size) {
      return encoded;
    }
  } catch {
    // Fall back to original blob if offscreen canvas encoding fails
  }
  return blob;
}

export async function defaultFetchMediaBlob(rawUrl: string): Promise<Blob> {
  const fetchUrl = rawUrl.startsWith('saveme-media://')
    ? resolveMediaUrl({ url: rawUrl }) || rawUrl
    : rawUrl;
  const response = await fetch(fetchUrl, {
    credentials: fetchUrl.startsWith('blob:') ? 'omit' : 'include',
  });
  if (!response.ok) {
    throw new Error(`Failed to fetch media (${response.status})`);
  }
  return response.blob();
}

export interface HydrateClipboardResult {
  json: string;
  convertedCount: number;
  failedCount: number;
  budgetExceeded: boolean;
  colorsNormalized: boolean;
  originalElements?: any[];
}

export interface HydrateClipboardOptions {
  isDarkMode?: boolean;
  cache?: BoundedDataUrlCache;
  maxImageBytes?: number;
  fetchBlob?: (url: string) => Promise<Blob>;
  blobToDataUrl?: (blob: Blob) => Promise<string>;
  downscaleBlob?: (blob: Blob) => Promise<Blob>;
}

let lastInternalClipboardSnapshot: {
  normalizedJson: string;
  originalElements: any[];
} | null = null;

/**
 * Records the pre-normalized MindSpace elements for the most recent normalized export
 * so pasting back into MindSpace restores original True-Color strokes losslessly while
 * leaving external `excalidraw.com` pastes untouched.
 */
export function recordInternalMindSpaceClipboard(
  normalizedJson: string,
  originalElements: any[]
): void {
  lastInternalClipboardSnapshot = {
    normalizedJson: normalizedJson.trim(),
    originalElements,
  };
}

export function restoreInternalMindSpaceElementsIfMatched(
  rawClipboardText: string | null | undefined
): any[] | null {
  if (!rawClipboardText || !lastInternalClipboardSnapshot) return null;
  if (rawClipboardText.trim() !== lastInternalClipboardSnapshot.normalizedJson) {
    return null;
  }
  return lastInternalClipboardSnapshot.originalElements;
}

export function clearInternalMindSpaceClipboard(): void {
  lastInternalClipboardSnapshot = null;
}

/**
 * Rewrites Excalidraw clipboard JSON (`excalidraw/clipboard` / `excalidraw-api/clipboard`)
 * for external paste portability:
 * - Normalizes MindSpace True-Color ink/fills (`#f0f6fc`, `#ffffff`, `#0d1117`) to
 *   standard Excalidraw values (`#1e1e1e`, `#ffffff`) for both vector-only and mixed copies.
 * - Converts non-portable image URLs (`saveme-media://`, `blob:`, `/api/...`) into
 *   self-contained `data:image/...;base64,...` DataURLs.
 *
 * Returns `null` when neither color normalization nor image hydration is needed.
 */
export async function hydrateClipboardPayloadForExport(
  rawText: string,
  options: HydrateClipboardOptions = {}
): Promise<HydrateClipboardResult | null> {
  if (typeof rawText !== 'string') return null;
  const trimmed = rawText.trimStart();
  if (
    !trimmed.startsWith('{') ||
    (!rawText.includes('excalidraw/clipboard') && !rawText.includes('excalidraw-api/clipboard'))
  ) {
    return null;
  }

  let parsed: ExcalidrawClipboardPayload;
  try {
    parsed = JSON.parse(trimmed);
  } catch {
    return null;
  }

  if (
    !parsed ||
    (parsed.type !== 'excalidraw/clipboard' && parsed.type !== 'excalidraw-api/clipboard') ||
    !Array.isArray(parsed.elements)
  ) {
    return null;
  }

  const isDarkMode = options.isDarkMode ?? true;
  const colorNorm = normalizeElementsForExternalExcalidrawExport(parsed.elements, isDarkMode);
  const needsFileHydration = hasNonPortableFiles(parsed);

  if (!needsFileHydration && !colorNorm.changed) {
    return null;
  }

  if (!needsFileHydration) {
    return {
      json: JSON.stringify({
        ...parsed,
        elements: colorNorm.elements,
      }),
      convertedCount: 0,
      failedCount: 0,
      budgetExceeded: false,
      colorsNormalized: true,
      originalElements: parsed.elements,
    };
  }

  const cache = options.cache;
  const maxImageBytes = options.maxImageBytes ?? DEFAULT_CLIPBOARD_IMAGE_BUDGET_BYTES;
  const fetchBlob = options.fetchBlob ?? defaultFetchMediaBlob;
  const toDataUrl = options.blobToDataUrl ?? defaultBlobToDataUrl;
  const downscaleBlob = options.downscaleBlob ?? defaultDownscaleImageBlob;

  const fileEntries = Object.entries(parsed.files || {});

  // Resolve cached hits + parallel fetches first so multi-image copies don't serialize network latency
  type ResolvedEntry = {
    fileId: string;
    fileObj: any;
    dataUrl?: string;
    blob?: Blob;
    failed?: boolean;
    alreadyPortable?: boolean;
  };

  const resolvedEntries: ResolvedEntry[] = await Promise.all(
    fileEntries.map(async ([fileId, fileObj]): Promise<ResolvedEntry> => {
      if (!fileObj || typeof fileObj !== 'object') {
        return { fileId, fileObj };
      }
      const rawUrl = (fileObj as { dataURL?: unknown }).dataURL;
      if (typeof rawUrl !== 'string' || rawUrl.length === 0) {
        return { fileId, fileObj };
      }
      if (isPortableDataUrl(rawUrl)) {
        return { fileId, fileObj, dataUrl: rawUrl, alreadyPortable: true };
      }

      const cacheKey = `${fileId}:${rawUrl}`;
      const cached = cache?.get(cacheKey);
      if (cached) {
        return { fileId, fileObj, dataUrl: cached };
      }

      try {
        const blob = await fetchBlob(rawUrl);
        const dataUrl = await toDataUrl(blob);
        if (!isPortableDataUrl(dataUrl)) {
          return { fileId, fileObj, failed: true };
        }
        cache?.set(cacheKey, dataUrl);
        return { fileId, fileObj, dataUrl, blob };
      } catch {
        return { fileId, fileObj, failed: true };
      }
    })
  );

  const nextFiles: Record<string, any> = {};
  let usedBytes = 0;
  let convertedCount = 0;
  let failedCount = 0;
  let budgetExceeded = false;

  for (const entry of resolvedEntries) {
    const { fileId, fileObj } = entry;
    if (!fileObj || typeof fileObj !== 'object') continue;

    if (entry.alreadyPortable && entry.dataUrl) {
      usedBytes += estimateDataUrlByteSize(entry.dataUrl);
      nextFiles[fileId] = fileObj;
      continue;
    }

    if (entry.failed || !entry.dataUrl) {
      if (entry.failed) failedCount++;
      nextFiles[fileId] = fileObj;
      continue;
    }

    let finalDataUrl = entry.dataUrl;
    let entryBytes = estimateDataUrlByteSize(finalDataUrl);

    if (usedBytes + entryBytes > maxImageBytes && entry.blob) {
      try {
        const smallerBlob = await downscaleBlob(entry.blob);
        if (smallerBlob.size < entry.blob.size) {
          const smallerDataUrl = await toDataUrl(smallerBlob);
          if (isPortableDataUrl(smallerDataUrl)) {
            finalDataUrl = smallerDataUrl;
            entryBytes = estimateDataUrlByteSize(finalDataUrl);
          }
        }
      } catch {
        // Keep original check below
      }
    }

    if (usedBytes + entryBytes > maxImageBytes) {
      budgetExceeded = true;
      nextFiles[fileId] = fileObj;
      continue;
    }

    usedBytes += entryBytes;
    convertedCount++;
    const resolvedMime = extractMimeFromDataUrl(finalDataUrl) || fileObj.mimeType;
    nextFiles[fileId] = {
      ...fileObj,
      dataURL: finalDataUrl,
      ...(resolvedMime ? { mimeType: resolvedMime } : {}),
    };
  }

  return {
    json: JSON.stringify({
      ...parsed,
      elements: colorNorm.elements,
      files: nextFiles,
    }),
    convertedCount,
    failedCount,
    budgetExceeded,
    colorsNormalized: colorNorm.changed,
    originalElements: colorNorm.changed ? parsed.elements : undefined,
  };
}
