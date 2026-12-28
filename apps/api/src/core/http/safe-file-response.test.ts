import { describe, it, expect } from 'vitest';
import { isUnsafeInlineFile } from './safe-file-response.js';

describe('isUnsafeInlineFile', () => {
  it.each([
    ['text/html', 'note.txt'],
    ['text/html; charset=utf-8', 'index.html'],
    ['application/xhtml+xml', 'page.xhtml'],
    ['image/svg+xml', 'icon.png'],
    ['application/octet-stream', 'exploit.svg'],
    ['application/javascript', 'app.js'],
    ['text/xml', 'data.xml'],
  ])('forces attachment for %s (%s)', (mime, name) => {
    expect(isUnsafeInlineFile(mime, name)).toBe(true);
  });

  it.each([
    ['image/png', 'diagram.png'],
    ['image/jpeg', 'photo.jpg'],
    ['application/pdf', 'paper.pdf'],
    ['text/plain', 'notes.txt'],
    ['text/markdown', 'readme.md'],
  ])('allows inline for %s (%s)', (mime, name) => {
    expect(isUnsafeInlineFile(mime, name)).toBe(false);
  });
});
