import { describe, it, expect } from 'vitest';
import type { JSONContent } from '@tiptap/react';
import {
  collectNoteMediaIds,
  hydrateNoteImages,
  sanitizeNoteForPersistence,
  validateNoteImageFile,
} from '../utils/noteMediaUtils';

describe('noteMediaUtils', () => {
  it('validates allowed image MIME types and size limits', () => {
    expect(validateNoteImageFile({ type: 'image/png', size: 1024, name: 'a.png' })).toEqual({
      ok: true,
    });
    expect(validateNoteImageFile({ type: 'image/svg+xml', size: 1024, name: 'a.svg' }).ok).toBe(
      false
    );
    expect(validateNoteImageFile({ type: 'image/png', size: 0, name: 'empty.png' }).ok).toBe(false);
    expect(
      validateNoteImageFile({ type: 'image/png', size: 30 * 1024 * 1024, name: 'huge.png' }).ok
    ).toBe(false);
  });

  it('canonicalizes runtime image URLs and strips ephemeral blob:/data: images on save', () => {
    const doc: JSONContent = {
      type: 'doc',
      content: [
        {
          type: 'image',
          attrs: {
            src: 'http://localhost:4000/api/v1/media/objects/obj-123/file',
            alt: 'saved',
            uploadStatus: 'ready',
            uploadId: 'tmp-1',
          },
        },
        {
          type: 'image',
          attrs: { src: 'blob:http://localhost:3000/abc', alt: 'temp' },
        },
        {
          type: 'image',
          attrs: { src: 'data:image/png;base64,iVBORw0KGgo=', alt: 'base64' },
        },
        {
          type: 'paragraph',
          content: [{ type: 'text', text: 'Kept text' }],
        },
      ],
    };

    const sanitized = sanitizeNoteForPersistence(doc);
    expect(sanitized.content).toHaveLength(2);
    expect(sanitized.content?.[0]?.attrs?.src).toBe('saveme-media://obj-123');
    expect(sanitized.content?.[0]?.attrs?.uploadStatus).toBeUndefined();
    expect(sanitized.content?.[0]?.attrs?.uploadId).toBeUndefined();
    expect(sanitized.content?.[1]?.type).toBe('paragraph');
  });

  it('returns an empty paragraph doc when all nodes were unsaved temp images', () => {
    const doc: JSONContent = {
      type: 'doc',
      content: [{ type: 'image', attrs: { src: 'blob:http://localhost:3000/only-temp' } }],
    };
    const sanitized = sanitizeNoteForPersistence(doc);
    expect(sanitized).toEqual({ type: 'doc', content: [{ type: 'paragraph' }] });
  });

  it('hydrates canonical saveme-media:// image nodes for web runtime', () => {
    const doc: JSONContent = {
      type: 'doc',
      content: [
        {
          type: 'image',
          attrs: { src: 'saveme-media://obj-999' },
        },
      ],
    };
    const hydrated = hydrateNoteImages(doc);
    expect(String(hydrated.content?.[0]?.attrs?.src)).toContain('/media/objects/obj-999/file');
  });

  it('collects unique referenced media object IDs', () => {
    const doc: JSONContent = {
      type: 'doc',
      content: [
        { type: 'image', attrs: { src: 'saveme-media://obj-1' } },
        { type: 'image', attrs: { src: 'http://localhost:4000/api/v1/media/objects/obj-2/file' } },
        { type: 'image', attrs: { src: 'saveme-media://obj-1' } },
      ],
    };
    expect(collectNoteMediaIds(doc)).toEqual(['obj-1', 'obj-2']);
  });
});
