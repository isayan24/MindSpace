import type { JSONContent } from '@tiptap/react';
import { apiClient } from '../../../lib/repository/http-repository';
import { resolveMediaUrl } from '../../../lib/media';
import { toCanonicalMediaUrl } from '../../scratchpad/utils/scratchpadMediaUtils';

export const ALLOWED_NOTE_IMAGE_TYPES = new Set([
  'image/png',
  'image/jpeg',
  'image/webp',
  'image/gif',
]);

export const MAX_NOTE_IMAGE_SIZE_BYTES = 25 * 1024 * 1024; // 25 MB (matches API multipart limit)

export interface NoteImageValidationError {
  ok: false;
  reason: string;
}

export interface NoteImageValidationSuccess {
  ok: true;
}

export function validateNoteImageFile(
  file: Pick<File, 'type' | 'size' | 'name'>
): NoteImageValidationSuccess | NoteImageValidationError {
  const mime = (file.type || '').toLowerCase();
  if (!ALLOWED_NOTE_IMAGE_TYPES.has(mime)) {
    return {
      ok: false,
      reason: `Unsupported image type "${mime || 'unknown'}". Allowed: PNG, JPG, WebP, GIF.`,
    };
  }

  if (file.size <= 0) {
    return {
      ok: false,
      reason: 'Image file is empty.',
    };
  }

  if (file.size > MAX_NOTE_IMAGE_SIZE_BYTES) {
    return {
      ok: false,
      reason: `Image exceeds the 25 MB size limit.`,
    };
  }

  return { ok: true };
}

/**
 * Normalizes a runtime image URL back into canonical `saveme-media://<objectId>` when possible.
 */
export function canonicalizeNoteImageUrl(url: string): string {
  if (!url) return url;
  return toCanonicalMediaUrl(url);
}

/**
 * Recursively walks a Tiptap `JSONContent` document and hydrates canonical
 * `saveme-media://<objectId>` image sources into runtime-renderable URLs
 * (`saveme-media://` on Desktop, `/api/v1/media/objects/<id>/file` on Web).
 */
export function hydrateNoteImages(node: JSONContent): JSONContent {
  if (!node || typeof node !== 'object') return node;

  let nextAttrs = node.attrs;
  if (node.type === 'image' && node.attrs && typeof node.attrs.src === 'string') {
    const rawSrc = node.attrs.src;
    if (rawSrc.startsWith('saveme-media://') || rawSrc.includes('/api/v1/media/objects/')) {
      const canonical = canonicalizeNoteImageUrl(rawSrc);
      const displayUrl = resolveMediaUrl({ url: canonical }) || canonical;
      nextAttrs = { ...node.attrs, src: displayUrl };
    }
  }

  const nextContent = Array.isArray(node.content)
    ? node.content.map((child) => hydrateNoteImages(child))
    : undefined;

  if (nextAttrs === node.attrs && nextContent === node.content) {
    return node;
  }

  return {
    ...node,
    ...(nextAttrs !== undefined ? { attrs: nextAttrs } : {}),
    ...(nextContent !== undefined ? { content: nextContent } : {}),
  };
}

/**
 * Recursively sanitizes a Tiptap `JSONContent` document before persisting to
 * SQLite / `sync_outbox` / Postgres:
 * - Converts runtime media URLs back to canonical `saveme-media://<objectId>`
 * - Drops any image node whose `src` is an ephemeral `blob:` or base64 `data:image/` URL
 *   so oversized or dangling payloads never enter the database or sync outbox.
 */
export function sanitizeNoteForPersistence(node: JSONContent): JSONContent {
  if (!node || typeof node !== 'object') return node;

  const nextContent: JSONContent[] = [];
  if (Array.isArray(node.content)) {
    for (const child of node.content) {
      if (child.type === 'image') {
        const rawSrc = typeof child.attrs?.src === 'string' ? child.attrs.src : '';
        if (!rawSrc || rawSrc.startsWith('blob:') || rawSrc.startsWith('data:image/')) {
          continue;
        }
        const canonical = canonicalizeNoteImageUrl(rawSrc);
        const cleanAttrs: Record<string, unknown> = { ...(child.attrs ?? {}), src: canonical };
        delete cleanAttrs.uploadStatus;
        delete cleanAttrs.uploadError;
        delete cleanAttrs.uploadId;
        nextContent.push({
          ...child,
          attrs: cleanAttrs,
        });
      } else {
        nextContent.push(sanitizeNoteForPersistence(child));
      }
    }
  }

  if (node.type === 'doc' && nextContent.length === 0) {
    return { type: 'doc', content: [{ type: 'paragraph' }] };
  }

  return {
    ...node,
    ...(Array.isArray(node.content) ? { content: nextContent } : {}),
  };
}

/**
 * Extracts unique `objectId`s referenced via `saveme-media://<objectId>` inside a note document.
 */
export function collectNoteMediaIds(node: JSONContent | null | undefined): string[] {
  const ids = new Set<string>();

  const walk = (current: JSONContent | null | undefined) => {
    if (!current || typeof current !== 'object') return;
    if (current.type === 'image' && typeof current.attrs?.src === 'string') {
      const canonical = canonicalizeNoteImageUrl(current.attrs.src);
      if (canonical.startsWith('saveme-media://')) {
        const objectId = canonical.slice('saveme-media://'.length).split(/[/?#]/)[0];
        if (objectId) ids.add(objectId);
      }
    }
    if (Array.isArray(current.content)) {
      for (const child of current.content) walk(child);
    }
  };

  walk(node);
  return Array.from(ids);
}

/**
 * Uploads a validated image file to the existing MindSpace media pipeline:
 * - Desktop: writes directly to local disk + SQLite `objects` via IPC (offline-first).
 * - Web: uploads via `POST media/objects` to S3 + Postgres.
 * Returns the canonical `saveme-media://<objectId>` URI and runtime display URL.
 */
export async function uploadNoteImage(
  file: File,
  signal?: AbortSignal
): Promise<{ canonicalUrl: string; displayUrl: string; objectId: string | null }> {
  const validation = validateNoteImageFile(file);
  if (!validation.ok) {
    throw new Error(validation.reason);
  }

  if (signal?.aborted) {
    throw new DOMException('Upload aborted', 'AbortError');
  }

  let canonicalUrl: string | null = null;

  if (typeof window !== 'undefined' && window.mindSpaceDesktop?.media?.saveObject) {
    const buffer = await file.arrayBuffer();
    if (signal?.aborted) {
      throw new DOMException('Upload aborted', 'AbortError');
    }
    const res = await window.mindSpaceDesktop.media.saveObject({
      buffer,
      filename: file.name || `note_image_${Date.now()}.png`,
      mimeType: file.type || 'image/png',
    });
    canonicalUrl = res?.url || (res?.objectId ? `saveme-media://${res.objectId}` : null);
  } else {
    const formData = new FormData();
    formData.append('file', file);
    const res = await apiClient
      .post('media/objects', {
        body: formData,
        timeout: 180000,
        signal,
      })
      .json<{ data?: { objectId?: string; url?: string } }>();
    const rawUrl =
      res?.data?.url || (res?.data?.objectId ? `saveme-media://${res.data.objectId}` : null);
    canonicalUrl = rawUrl ? toCanonicalMediaUrl(rawUrl) : null;
  }

  if (!canonicalUrl) {
    throw new Error('Server did not return a valid media URL.');
  }

  const displayUrl = resolveMediaUrl({ url: canonicalUrl }) || canonicalUrl;
  const objectId = canonicalUrl.startsWith('saveme-media://')
    ? canonicalUrl.slice('saveme-media://'.length).split(/[/?#]/)[0] || null
    : null;

  return { canonicalUrl, displayUrl, objectId };
}
