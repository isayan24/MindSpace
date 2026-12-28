import { describe, it, expect } from 'vitest';
import {
  countNoteWords,
  extractNotePreviewText,
  parseNoteDocument,
  serializeNoteDocument,
} from '../utils/noteDocument';

describe('noteDocument', () => {
  it('parses empty content into a valid empty Tiptap doc', () => {
    const res = parseNoteDocument({ textContent: '', metadata: {} });
    expect(res.doc).toEqual({ type: 'doc', content: [{ type: 'paragraph' }] });
    expect(res.format).toBe('plain');
    expect(res.isLegacy).toBe(true);
  });

  it('round-trips valid Tiptap JSON documents', () => {
    const doc = {
      type: 'doc',
      content: [
        { type: 'heading', attrs: { level: 1 }, content: [{ type: 'text', text: 'Title' }] },
        { type: 'paragraph', content: [{ type: 'text', text: 'Hello world' }] },
      ],
    };
    const serialized = serializeNoteDocument(doc);
    const parsed = parseNoteDocument({
      textContent: serialized,
      metadata: { noteFormat: 'tiptap-json' },
    });

    expect(parsed.format).toBe('tiptap-json');
    expect(parsed.isLegacy).toBe(false);
    expect(parsed.doc).toEqual(doc);
    expect(countNoteWords(parsed.doc)).toBe(3);
  });

  it('safely handles corrupt JSON without throwing', () => {
    const parsed = parseNoteDocument({
      textContent: '{broken json',
      metadata: { noteFormat: 'tiptap-json' },
    });
    expect(parsed.doc.type).toBe('doc');
    expect(parsed.isLegacy).toBe(true);
  });

  it('strips legacy HTML tags safely into plain text paragraphs', () => {
    const parsed = parseNoteDocument({
      textContent: '<p>Hello <b>MindSpace</b></p><script>alert(1)</script>',
      metadata: { noteFormat: 'html' },
    });
    expect(parsed.format).toBe('html');
    expect(parsed.isLegacy).toBe(true);
    const text = extractNotePreviewText(serializeNoteDocument(parsed.doc));
    expect(text).toContain('Hello MindSpace');
    expect(text).not.toContain('<b>');
  });

  it('extracts concise preview text from Tiptap JSON and truncates cleanly', () => {
    const doc = {
      type: 'doc',
      content: [
        { type: 'paragraph', content: [{ type: 'text', text: 'First line' }] },
        { type: 'paragraph', content: [{ type: 'text', text: 'Second line with more words' }] },
      ],
    };
    const preview = extractNotePreviewText(serializeNoteDocument(doc), 18);
    expect(preview.length).toBeLessThanOrEqual(18);
    expect(preview.endsWith('…')).toBe(true);
  });
});
