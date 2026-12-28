import { describe, expect, it } from 'vitest';
import { compareAsciiIds, parseSyncCursor } from './sync.service.js';
import { PresignedUploadBodySchema, SyncPullQuerySchema } from './sync.schema.js';

describe('sync cursor & schema hardening', () => {
  it('parses ISO and composite timestamp|id cursors without dropping embedded pipes', () => {
    const legacy = parseSyncCursor('2026-12-28T10:00:00.000Z');
    expect(legacy.date.toISOString()).toBe('2026-12-28T10:00:00.000Z');
    expect(legacy.tieId).toBeNull();

    const withPipe = parseSyncCursor('2026-12-28T10:00:00.000Z|abc|def');
    expect(withPipe.date.toISOString()).toBe('2026-12-28T10:00:00.000Z');
    expect(withPipe.tieId).toBe('abc|def');

    expect(() => parseSyncCursor('2026-12-28T10:00:00.000Z|')).toThrow();
    expect(() => parseSyncCursor('not-a-date')).toThrow();
  });

  it('orders IDs using ASCII code-unit comparison matching PostgreSQL C collation', () => {
    expect(compareAsciiIds('B', 'a')).toBe(-1);
    expect(compareAsciiIds('a-b', 'a_b')).toBe(-1);
    expect(compareAsciiIds('same', 'same')).toBe(0);
  });

  it('accepts max-length composite cursors and rejects header-injection MIME types', () => {
    const maxCursor = `2026-12-28T10:00:00.000Z|${'a'.repeat(200)}`;
    expect(SyncPullQuerySchema.safeParse({ cursor: maxCursor }).success).toBe(true);

    expect(
      PresignedUploadBodySchema.safeParse({
        objectId: 'obj_123',
        originalFilename: 'photo.png',
        mimeType: 'image/png',
        sizeBytes: 1024,
        checksum: null,
      }).success,
    ).toBe(true);

    expect(
      PresignedUploadBodySchema.safeParse({
        objectId: 'obj_123',
        originalFilename: 'photo.png',
        mimeType: 'image/png\r\nX-Injected: 1',
        sizeBytes: 1024,
      }).success,
    ).toBe(false);

    expect(
      PresignedUploadBodySchema.safeParse({
        objectId: 'obj_123',
        originalFilename: 'photo.png',
        mimeType: 'image/png;\r\nX-Evil=1',
        sizeBytes: 1024,
      }).success,
    ).toBe(false);

    expect(
      PresignedUploadBodySchema.safeParse({
        objectId: 'obj_123',
        originalFilename: 'photo.png',
        mimeType: 'image/png;\ncharset=utf-8',
        sizeBytes: 1024,
      }).success,
    ).toBe(false);

    expect(
      PresignedUploadBodySchema.safeParse({
        objectId: 'obj_123',
        originalFilename: 'photo.png',
        mimeType: 'image/png; charset=utf-8',
        sizeBytes: 1024,
      }).success,
    ).toBe(true);
  });
});
