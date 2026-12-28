import { describe, it, expect } from 'vitest';
import {
  MAX_NOTE_CONTENT_LENGTH,
  SaveTextSchema,
  UpdateResourceSchema,
} from '@mindspace/validation';
import { serializeNoteDocument } from '../utils/noteDocument';
import { sanitizeNoteForPersistence } from '../utils/noteMediaUtils';

describe('note validation & persistence guards', () => {
  it('accepts valid serialized Tiptap JSON notes in SaveTextSchema and UpdateResourceSchema', () => {
    const content = serializeNoteDocument(
      sanitizeNoteForPersistence({
        type: 'doc',
        content: [
          { type: 'paragraph', content: [{ type: 'text', text: 'Production note body' }] },
          { type: 'image', attrs: { src: 'blob:http://localhost:3000/ephemeral' } },
          { type: 'image', attrs: { src: 'saveme-media://obj-abc' } },
        ],
      })
    );

    const createParsed = SaveTextSchema.safeParse({
      title: 'My Note',
      content,
    });
    expect(createParsed.success).toBe(true);

    const updateParsed = UpdateResourceSchema.safeParse({
      title: 'Updated Note',
      content,
      metadata: {
        noteFormat: 'tiptap-json',
        wordCount: 3,
        mediaObjectIds: ['obj-abc'],
      },
    });
    expect(updateParsed.success).toBe(true);
    expect(content).not.toContain('blob:');
    expect(content).toContain('saveme-media://obj-abc');
  });

  it('rejects oversized note content payloads above MAX_NOTE_CONTENT_LENGTH', () => {
    const oversized = 'a'.repeat(MAX_NOTE_CONTENT_LENGTH + 1);

    const createParsed = SaveTextSchema.safeParse({
      title: 'Too Big',
      content: oversized,
    });
    expect(createParsed.success).toBe(false);

    const updateParsed = UpdateResourceSchema.safeParse({
      content: oversized,
    });
    expect(updateParsed.success).toBe(false);
  });

  it('rejects empty content strings on save and update', () => {
    expect(SaveTextSchema.safeParse({ title: 'Empty', content: '' }).success).toBe(false);
    expect(UpdateResourceSchema.safeParse({ content: '' }).success).toBe(false);
  });
});
