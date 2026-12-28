import { describe, it, expect, afterEach, vi } from 'vitest';
import {
  BoundedDataUrlCache,
  buildWhiteboardCanvasPicks,
  clearInternalMindSpaceClipboard,
  cloneExcalidrawElementsForPaste,
  computeExcalidrawClipboardOffset,
  dataUrlToFile,
  hydrateClipboardPayloadForExport,
  hydrateScratchpadFiles,
  LEGACY_DARK_INK,
  LEGACY_LIGHT_BG,
  normalizeElementsForExternalExcalidrawExport,
  normalizeSceneForTrueColor,
  parseExcalidrawClipboardPayload,
  parseExcalidrawClipboardWithImages,
  recordInternalMindSpaceClipboard,
  restoreInternalMindSpaceElementsIfMatched,
  sanitizeFilesForPersistence,
  shouldBlockEmptyOverwrite,
  toCanonicalMediaUrl,
  TRUECOLOR_DARK_BG,
  TRUECOLOR_DARK_CANVAS_PICKS,
  TRUECOLOR_DARK_INK,
  isTrueColorDarkCanvasBg,
} from './scratchpadMediaUtils';

describe('scratchpadMediaUtils', () => {
  afterEach(() => {
    delete (globalThis as any).window;
  });

  it('normalizes web media object URLs back to canonical saveme-media:// URIs', () => {
    expect(toCanonicalMediaUrl('saveme-media://obj-123')).toBe('saveme-media://obj-123');
    expect(toCanonicalMediaUrl('http://localhost:4000/api/v1/media/objects/obj-123/file')).toBe(
      'saveme-media://obj-123'
    );
    expect(toCanonicalMediaUrl('/api/v1/media/objects/obj-456/file')).toBe(
      'saveme-media://obj-456'
    );
  });

  it('hydrates canonical saveme-media:// URIs for web vs desktop runtimes', () => {
    const rawFiles = {
      f1: { id: 'f1', dataURL: 'saveme-media://obj-abc', mimeType: 'image/png', created: 1 },
    } as any;

    // Web runtime (no mindSpaceDesktop)
    (globalThis as any).window = {};
    const webHydrated = hydrateScratchpadFiles(rawFiles);
    expect((webHydrated.f1 as any).dataURL).toMatch(/\/api\/v1\/media\/objects\/obj-abc\/file$/);

    // Desktop runtime
    (globalThis as any).window = { mindSpaceDesktop: { isDesktop: true } };
    const desktopHydrated = hydrateScratchpadFiles(rawFiles);
    expect((desktopHydrated.f1 as any).dataURL).toBe('saveme-media://obj-abc');
  });

  it('strips unpersisted blob: and data:image/ URLs while keeping resolved canonical URLs', () => {
    const files = {
      uploadedPendingSwap: {
        id: 'uploadedPendingSwap',
        dataURL: 'blob:http://localhost:3000/temp-1',
        mimeType: 'image/png',
        created: 1,
      },
      stillUploadingBlob: {
        id: 'stillUploadingBlob',
        dataURL: 'blob:http://localhost:3000/temp-2',
        mimeType: 'image/png',
        created: 2,
      },
      rawBase64: {
        id: 'rawBase64',
        dataURL: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUg==',
        mimeType: 'image/png',
        created: 3,
      },
      existingWebUrl: {
        id: 'existingWebUrl',
        dataURL: 'http://localhost:4000/api/v1/media/objects/obj-999/file',
        mimeType: 'image/png',
        created: 4,
      },
    } as any;

    const sanitized = sanitizeFilesForPersistence(files, {
      uploadedPendingSwap: 'saveme-media://obj-111',
    });

    expect(Object.keys(sanitized)).toEqual(['uploadedPendingSwap', 'existingWebUrl']);
    expect((sanitized.uploadedPendingSwap as any).dataURL).toBe('saveme-media://obj-111');
    expect((sanitized.existingWebUrl as any).dataURL).toBe('saveme-media://obj-999');
  });

  it('detects external Excalidraw clipboard JSON containing base64 images and ignores vector-only clips', () => {
    const withImages = {
      getData: (type: string) =>
        type === 'text/plain'
          ? JSON.stringify({
              type: 'excalidraw/clipboard',
              elements: [{ id: 'e1', type: 'image', fileId: 'f1' }],
              files: {
                f1: { id: 'f1', dataURL: 'data:image/png;base64,AAAA', mimeType: 'image/png' },
              },
            })
          : '',
    };

    const parsed = parseExcalidrawClipboardWithImages(withImages);
    expect(parsed).not.toBeNull();
    expect(parsed?.elements).toHaveLength(1);

    const vectorOnly = {
      getData: (type: string) =>
        type === 'text/plain'
          ? JSON.stringify({
              type: 'excalidraw/clipboard',
              elements: [{ id: 'e2', type: 'rectangle' }],
              files: {},
            })
          : '',
    };

    expect(parseExcalidrawClipboardWithImages(vectorOnly)).toBeNull();
  });

  it('converts valid data:image/ DataURLs into File instances and rejects invalid ones', () => {
    const file = dataUrlToFile('data:image/png;base64,iVBORw0KGgo=', 'diagram.png');
    expect(file).toBeInstanceOf(File);
    expect(file?.type).toBe('image/png');
    expect(file?.name).toBe('diagram.png');
    expect(file?.size).toBeGreaterThan(0);

    expect(dataUrlToFile('https://example.com/img.png')).toBeNull();
  });

  it('normalizes legacy white canvas and dark ink strokes for True-Color dark mode without altering images', () => {
    const result = normalizeSceneForTrueColor({
      elements: [
        { id: 'r1', type: 'rectangle', strokeColor: '#1e1e1e', backgroundColor: 'transparent' },
        { id: 'r2', type: 'rectangle', strokeColor: '#e03131', backgroundColor: 'transparent' },
        { id: 'i1', type: 'image', fileId: 'f1', status: 'pending', strokeColor: 'transparent' },
      ],
      appState: { viewBackgroundColor: '#ffffff', theme: 'dark' },
      files: { f1: { id: 'f1', dataURL: 'saveme-media://obj-1' } } as any,
      isDarkMode: true,
    });

    expect(result.appState.theme).toBe('light');
    expect(result.appState.viewBackgroundColor).toBe(TRUECOLOR_DARK_BG);
    expect(result.appState.currentItemStrokeColor).toBe(TRUECOLOR_DARK_INK);
    expect(result.elements[0].strokeColor).toBe(TRUECOLOR_DARK_INK);
    expect(result.elements[1].strokeColor).toBe('#e03131');
    expect(result.elements[2].status).toBe('saved');
  });

  it('blocks un-interacted empty-scene overwrites when scene was originally non-empty', () => {
    expect(
      shouldBlockEmptyOverwrite({
        hadNonEmptyScene: true,
        hasUserInteracted: false,
        nextElements: [],
      })
    ).toBe(true);

    expect(
      shouldBlockEmptyOverwrite({
        hadNonEmptyScene: true,
        hasUserInteracted: true,
        nextElements: [],
      })
    ).toBe(false);
  });

  it('parses both vector-only and api Excalidraw clipboard payloads', () => {
    const vectorClip = {
      getData: (type: string) =>
        type === 'text/plain'
          ? JSON.stringify({
              type: 'excalidraw-api/clipboard',
              elements: [{ id: 'rect1', type: 'rectangle', x: 10, y: 20, width: 100, height: 50 }],
            })
          : '',
    };

    const parsed = parseExcalidrawClipboardPayload(vectorClip);
    expect(parsed).not.toBeNull();
    expect(parsed?.elements).toHaveLength(1);
    expect(parseExcalidrawClipboardWithImages(vectorClip)).toBeNull();
  });

  it('clones pasted Excalidraw elements while remapping IDs, groups, bindings, and filling missing colors/scale', () => {
    const elements = [
      {
        id: 'box-1',
        type: 'rectangle',
        x: 100,
        y: 100,
        width: 200,
        height: 100,
        groupIds: ['grp-1'],
        boundElements: [
          { id: 'txt-1', type: 'text' },
          { id: 'arr-1', type: 'arrow' },
        ],
      },
      {
        id: 'txt-1',
        type: 'text',
        x: 120,
        y: 120,
        width: 160,
        height: 60,
        containerId: 'box-1',
        groupIds: ['grp-1'],
      },
      {
        id: 'arr-1',
        type: 'arrow',
        x: 300,
        y: 150,
        width: 100,
        height: 0,
        startBinding: { elementId: 'box-1', focus: 0, gap: 4 },
        endBinding: { elementId: 'external-missing', focus: 0, gap: 4 },
      },
      {
        id: 'img-1',
        type: 'image',
        x: 0,
        y: 0,
        width: 100,
        height: 100,
        fileId: 'orig-file',
        status: 'pending',
      },
    ];

    const { offsetX, offsetY } = computeExcalidrawClipboardOffset(elements, { x: 500, y: 400 });
    const fileIdMap = new Map([['orig-file', 'new-file']]);
    const cloned = cloneExcalidrawElementsForPaste(elements, { offsetX, offsetY, fileIdMap });

    expect(cloned).toHaveLength(4);
    const [box, txt, arr, img] = cloned;

    expect(box.id).not.toBe('box-1');
    expect(txt.id).not.toBe('txt-1');
    expect(arr.id).not.toBe('arr-1');
    expect(txt.containerId).toBe(box.id);
    expect(box.groupIds[0]).not.toBe('grp-1');
    expect(box.groupIds[0]).toBe(txt.groupIds[0]);
    expect(box.boundElements).toEqual([
      { id: txt.id, type: 'text' },
      { id: arr.id, type: 'arrow' },
    ]);
    expect(arr.startBinding).toEqual({ elementId: box.id, focus: 0, gap: 4 });
    expect(arr.endBinding).toBeNull();
    expect(img.fileId).toBe('new-file');
    expect(img.status).toBe('saved');
    expect(img.scale).toEqual([1, 1]);
    expect(img.backgroundColor).toBe('transparent');
  });

  it('repairs legacy elements missing backgroundColor/strokeColor/scale and filters nulls in normalizeSceneForTrueColor', () => {
    const result = normalizeSceneForTrueColor({
      elements: [
        null,
        { id: 'img-legacy', type: 'image', fileId: 'f1', status: 'pending' },
      ],
      appState: { viewBackgroundColor: TRUECOLOR_DARK_BG },
      files: { f1: { id: 'f1', dataURL: 'saveme-media://obj-1' } } as any,
      isDarkMode: true,
    });

    expect(result.elements).toHaveLength(1);
    expect(result.elements[0].backgroundColor).toBe('transparent');
    expect(result.elements[0].strokeColor).toBe('transparent');
    expect(result.elements[0].scale).toEqual([1, 1]);
    expect(result.elements[0].status).toBe('saved');
  });

  it('returns null on hydrateClipboardPayloadForExport for plain text, vector-only, and already-portable clips', async () => {
    expect(await hydrateClipboardPayloadForExport('hello world')).toBeNull();
    expect(await hydrateClipboardPayloadForExport('{"foo":"bar"}')).toBeNull();

    const vectorOnly = JSON.stringify({
      type: 'excalidraw/clipboard',
      elements: [{ id: 'r1', type: 'rectangle' }],
      files: {},
    });
    expect(await hydrateClipboardPayloadForExport(vectorOnly)).toBeNull();

    const alreadyBase64 = JSON.stringify({
      type: 'excalidraw/clipboard',
      elements: [{ id: 'i1', type: 'image', fileId: 'f1' }],
      files: { f1: { id: 'f1', dataURL: 'data:image/png;base64,AAAA', mimeType: 'image/png' } },
    });
    expect(await hydrateClipboardPayloadForExport(alreadyBase64)).toBeNull();
  });

  it('hydrates saveme-media://, blob:, and API URLs to base64 DataURLs and reuses bounded LRU cache', async () => {
    const cache = new BoundedDataUrlCache(10, 1024 * 1024);
    const fetchBlob = vi.fn(async (url: string) => {
      const tag = url.includes('obj-1') ? 'PNG1' : url.startsWith('blob:') ? 'BLOB2' : 'API3';
      return new Blob([tag], { type: 'image/png' });
    });

    const inputJson = JSON.stringify({
      type: 'excalidraw/clipboard',
      elements: [
        { id: 'r1', type: 'rectangle' },
        { id: 'i1', type: 'image', fileId: 'f1' },
        { id: 'i2', type: 'image', fileId: 'f2' },
        { id: 'i3', type: 'image', fileId: 'f3' },
      ],
      files: {
        f1: { id: 'f1', dataURL: 'saveme-media://obj-1', mimeType: 'image/png' },
        f2: { id: 'f2', dataURL: 'blob:http://localhost:3000/abc-123', mimeType: 'image/png' },
        f3: {
          id: 'f3',
          dataURL: 'http://localhost:4000/api/v1/media/objects/obj-3/file',
          mimeType: 'image/png',
        },
      },
    });

    const first = await hydrateClipboardPayloadForExport(inputJson, { cache, fetchBlob });
    expect(first).not.toBeNull();
    expect(first?.convertedCount).toBe(3);
    expect(first?.failedCount).toBe(0);
    expect(first?.budgetExceeded).toBe(false);
    expect(fetchBlob).toHaveBeenCalledTimes(3);

    const parsed = JSON.parse(first!.json);
    expect(parsed.elements).toHaveLength(4);
    expect(parsed.files.f1.dataURL).toMatch(/^data:image\/png;base64,/);
    expect(parsed.files.f2.dataURL).toMatch(/^data:image\/png;base64,/);
    expect(parsed.files.f3.dataURL).toMatch(/^data:image\/png;base64,/);

    // Second copy should hit LRU cache with 0 additional fetches
    const second = await hydrateClipboardPayloadForExport(inputJson, { cache, fetchBlob });
    expect(second?.convertedCount).toBe(3);
    expect(fetchBlob).toHaveBeenCalledTimes(3);
  });

  it('evicts oldest entries cleanly in BoundedDataUrlCache when maxEntries or maxBytes is exceeded', () => {
    const cache = new BoundedDataUrlCache(2, 1024);
    cache.set('k1', 'data:image/png;base64,AAAA');
    cache.set('k2', 'data:image/png;base64,BBBB');
    // Touch k1 so k2 becomes least-recently-used
    expect(cache.get('k1')).toBe('data:image/png;base64,AAAA');
    cache.set('k3', 'data:image/png;base64,CCCC');

    expect(cache.size).toBe(2);
    expect(cache.get('k2')).toBeUndefined();
    expect(cache.get('k1')).toBe('data:image/png;base64,AAAA');
    expect(cache.get('k3')).toBe('data:image/png;base64,CCCC');
  });

  it('degrades gracefully per image on fetch errors and enforces soft byte budget', async () => {
    const fetchBlob = vi.fn(async (url: string) => {
      if (url.includes('broken')) {
        throw new Error('Network offline');
      }
      if (url.includes('huge')) {
        return new Blob([new Uint8Array(128)], { type: 'image/png' });
      }
      return new Blob([new Uint8Array(16)], { type: 'image/png' });
    });

    const clip = JSON.stringify({
      type: 'excalidraw/clipboard',
      elements: [
        { id: 'r1', type: 'rectangle' },
        { id: 'i1', type: 'image', fileId: 'fOk' },
        { id: 'i2', type: 'image', fileId: 'fBroken' },
        { id: 'i3', type: 'image', fileId: 'fHuge' },
      ],
      files: {
        fOk: { id: 'fOk', dataURL: 'saveme-media://ok', mimeType: 'image/png' },
        fBroken: { id: 'fBroken', dataURL: 'saveme-media://broken', mimeType: 'image/png' },
        fHuge: { id: 'fHuge', dataURL: 'saveme-media://huge', mimeType: 'image/png' },
      },
    });

    const result = await hydrateClipboardPayloadForExport(clip, {
      fetchBlob,
      downscaleBlob: async (b) => b,
      maxImageBytes: 64,
    });

    expect(result).not.toBeNull();
    expect(result?.convertedCount).toBe(1);
    expect(result?.failedCount).toBe(1);
    expect(result?.budgetExceeded).toBe(true);

    const out = JSON.parse(result!.json);
    expect(out.files.fOk.dataURL).toMatch(/^data:image\/png;base64,/);
    expect(out.files.fBroken.dataURL).toBe('saveme-media://broken');
    expect(out.files.fHuge.dataURL).toBe('saveme-media://huge');
  });

  it('normalizes True-Color dark strokes and fills for external excalidraw.com export while preserving colored elements', async () => {
    const vectorClip = JSON.stringify({
      type: 'excalidraw/clipboard',
      elements: [
        {
          id: 't1',
          type: 'text',
          strokeColor: TRUECOLOR_DARK_INK,
          backgroundColor: 'transparent',
        },
        {
          id: 'r1',
          type: 'rectangle',
          strokeColor: '#ffffff',
          backgroundColor: TRUECOLOR_DARK_BG,
        },
        {
          id: 'r2',
          type: 'rectangle',
          strokeColor: '#f08c00',
          backgroundColor: 'transparent',
        },
      ],
      files: {},
    });

    const exported = await hydrateClipboardPayloadForExport(vectorClip, { isDarkMode: true });
    expect(exported).not.toBeNull();
    expect(exported?.colorsNormalized).toBe(true);
    expect(exported?.convertedCount).toBe(0);

    const parsed = JSON.parse(exported!.json);
    expect(parsed.elements[0].strokeColor).toBe(LEGACY_DARK_INK);
    expect(parsed.elements[1].strokeColor).toBe(LEGACY_DARK_INK);
    expect(parsed.elements[1].backgroundColor).toBe(LEGACY_LIGHT_BG);
    expect(parsed.elements[2].strokeColor).toBe('#f08c00');

    // Light mode copy with standard dark ink should fast-path return null
    const lightClip = JSON.stringify({
      type: 'excalidraw/clipboard',
      elements: [{ id: 'r3', type: 'rectangle', strokeColor: LEGACY_DARK_INK, backgroundColor: '#ffffff' }],
      files: {},
    });
    expect(await hydrateClipboardPayloadForExport(lightClip, { isDarkMode: false })).toBeNull();
  });

  it('restores original True-Color strokes for internal MindSpace pastes while leaving external pastes untouched', () => {
    clearInternalMindSpaceClipboard();

    const originalElements = [
      { id: 'r1', type: 'rectangle', strokeColor: TRUECOLOR_DARK_INK, backgroundColor: 'transparent' },
    ];
    const { elements: normalizedElements } = normalizeElementsForExternalExcalidrawExport(
      originalElements,
      true
    );
    const normalizedJson = JSON.stringify({
      type: 'excalidraw/clipboard',
      elements: normalizedElements,
      files: {},
    });

    recordInternalMindSpaceClipboard(normalizedJson, originalElements);

    // Matching internal paste restores original #f0f6fc elements
    expect(restoreInternalMindSpaceElementsIfMatched(normalizedJson)).toEqual(originalElements);

    // Different external excalidraw.com payload does NOT match
    const externalJson = JSON.stringify({
      type: 'excalidraw/clipboard',
      elements: [{ id: 'ext1', type: 'rectangle', strokeColor: LEGACY_DARK_INK }],
      files: {},
    });
    expect(restoreInternalMindSpaceElementsIfMatched(externalJson)).toBeNull();
  });

  it('preserves all curated dark canvas background shades in dark mode and migrates them to light on theme switch', () => {
    expect(TRUECOLOR_DARK_CANVAS_PICKS.length).toBeGreaterThanOrEqual(5);

    for (const { color } of TRUECOLOR_DARK_CANVAS_PICKS) {
      expect(isTrueColorDarkCanvasBg(color)).toBe(true);
      expect(isTrueColorDarkCanvasBg(`  ${color.toUpperCase()} `)).toBe(true);

      const darkRes = normalizeSceneForTrueColor({
        elements: [{ id: 'rect-1', type: 'rectangle', strokeColor: TRUECOLOR_DARK_INK }],
        appState: { viewBackgroundColor: color },
        files: {},
        isDarkMode: true,
      });
      expect(darkRes.appState.viewBackgroundColor).toBe(color);
      expect(darkRes.elements[0].strokeColor).toBe(TRUECOLOR_DARK_INK);

      const lightRes = normalizeSceneForTrueColor({
        elements: darkRes.elements,
        appState: darkRes.appState,
        files: {},
        isDarkMode: false,
      });
      expect(lightRes.appState.viewBackgroundColor).toBe(LEGACY_LIGHT_BG);
      expect(lightRes.elements[0].strokeColor).toBe(LEGACY_DARK_INK);
    }

    expect(isTrueColorDarkCanvasBg(LEGACY_LIGHT_BG)).toBe(false);
    expect(isTrueColorDarkCanvasBg(null)).toBe(false);
  });

  it('migrates theme-managed canvas backgrounds and inks across design system presets while keeping custom colors', () => {
    // 1. Legacy dark (#0d1117 / #f0f6fc) -> Folio Dark (#28241f / #efe6d6)
    const folioDark = normalizeSceneForTrueColor({
      elements: [
        { id: 't1', type: 'text', strokeColor: TRUECOLOR_DARK_INK },
        { id: 'c1', type: 'rectangle', strokeColor: '#f08c00' },
      ],
      appState: { viewBackgroundColor: TRUECOLOR_DARK_BG },
      files: {},
      isDarkMode: true,
      targetBg: '#28241f',
      targetInk: '#efe6d6',
    });
    expect(folioDark.appState.viewBackgroundColor).toBe('#28241f');
    expect(folioDark.appState.currentItemStrokeColor).toBe('#efe6d6');
    expect(folioDark.elements[0].strokeColor).toBe('#efe6d6');
    expect(folioDark.elements[1].strokeColor).toBe('#f08c00');

    // 2. Folio Dark -> Folio Light (#f9f2e8 / #1d1b18)
    const folioLight = normalizeSceneForTrueColor({
      elements: folioDark.elements,
      appState: folioDark.appState,
      files: {},
      isDarkMode: false,
      targetBg: '#f9f2e8',
      targetInk: '#1d1b18',
      previousBg: '#28241f',
      previousInk: '#efe6d6',
    });
    expect(folioLight.appState.viewBackgroundColor).toBe('#f9f2e8');
    expect(folioLight.appState.currentItemStrokeColor).toBe('#1d1b18');
    expect(folioLight.elements[0].strokeColor).toBe('#1d1b18');
    expect(folioLight.elements[1].strokeColor).toBe('#f08c00');

    // 3. Folio Light -> Editorial Light (#ffffff / #1e1e1e)
    const editorialLight = normalizeSceneForTrueColor({
      elements: folioLight.elements,
      appState: folioLight.appState,
      files: {},
      isDarkMode: false,
      targetBg: '#ffffff',
      targetInk: '#1e1e1e',
      previousBg: '#f9f2e8',
      previousInk: '#1d1b18',
    });
    expect(editorialLight.appState.viewBackgroundColor).toBe('#ffffff');
    expect(editorialLight.elements[0].strokeColor).toBe('#1e1e1e');

    // 4. Future custom dark preset (#151828 / #e4e8ff) -> Folio Dark via previousBg/previousInk
    const futureToFolio = normalizeSceneForTrueColor({
      elements: [{ id: 't2', type: 'text', strokeColor: '#e4e8ff' }],
      appState: { viewBackgroundColor: '#151828', currentItemStrokeColor: '#e4e8ff' },
      files: {},
      isDarkMode: true,
      targetBg: '#28241f',
      targetInk: '#efe6d6',
      previousBg: '#151828',
      previousInk: '#e4e8ff',
    });
    expect(futureToFolio.appState.viewBackgroundColor).toBe('#28241f');
    expect(futureToFolio.elements[0].strokeColor).toBe('#efe6d6');

    // 5. Intentional custom dark tint (#1d1527) is preserved across dark theme switches
    const customDarkTint = normalizeSceneForTrueColor({
      elements: [{ id: 't3', type: 'text', strokeColor: '#efe6d6' }],
      appState: { viewBackgroundColor: '#1d1527' },
      files: {},
      isDarkMode: true,
      targetBg: '#0b0b0b',
      targetInk: '#ededed',
      previousBg: '#28241f',
      previousInk: '#efe6d6',
    });
    expect(customDarkTint.appState.viewBackgroundColor).toBe('#1d1527');

    // 6. Jelly Light (#fffdf8 / #111111) -> Jelly Dark (#181818 / #f5f2ea)
    const jellyDark = normalizeSceneForTrueColor({
      elements: [{ id: 't4', type: 'text', strokeColor: '#111111' }],
      appState: { viewBackgroundColor: '#fffdf8', currentItemStrokeColor: '#111111' },
      files: {},
      isDarkMode: true,
      targetBg: '#181818',
      targetInk: '#f5f2ea',
      previousBg: '#fffdf8',
      previousInk: '#111111',
    });
    expect(jellyDark.appState.viewBackgroundColor).toBe('#181818');
    expect(jellyDark.appState.currentItemStrokeColor).toBe('#f5f2ea');
    expect(jellyDark.elements[0].strokeColor).toBe('#f5f2ea');
  });

  it('builds deduplicated theme-first canvas background picks for dark and light modes', () => {
    const darkPicks = buildWhiteboardCanvasPicks({
      isDarkMode: true,
      canvasBg: '#28241f',
      secondaryBg: '#211e1a',
    });
    expect(darkPicks[0]).toEqual({ color: '#28241f', label: 'Active Theme Canvas' });
    expect(darkPicks[1]).toEqual({ color: '#211e1a', label: 'Theme Surface Ring' });
    expect(darkPicks.length).toBeLessThanOrEqual(6);

    const lightPicks = buildWhiteboardCanvasPicks({
      isDarkMode: false,
      canvasBg: '#ffffff',
      secondaryBg: '#f5f5f3',
    });
    expect(lightPicks[0]).toEqual({ color: '#ffffff', label: 'Active Theme Canvas' });
    expect(lightPicks.filter((p) => p.color.toLowerCase() === '#ffffff')).toHaveLength(1);
  });
});
