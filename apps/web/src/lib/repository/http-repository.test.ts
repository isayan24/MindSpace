import { describe, expect, it, vi, afterEach } from 'vitest';
import { httpRepository } from './http-repository';

describe('httpRepository.annotations fallback', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('returns [] on HTTP 404 for listByUrl and listByResource', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response(JSON.stringify({ error: { message: 'Not Found' } }), { status: 404 })),
    );

    await expect(httpRepository.annotations.listByUrl('https://example.com')).resolves.toEqual([]);
    await expect(httpRepository.annotations.listByResource('res-1')).resolves.toEqual([]);
  });

  it('rethrows non-404 errors for listByUrl and listByResource', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response(JSON.stringify({ error: { message: 'Boom' } }), { status: 500 })),
    );

    await expect(httpRepository.annotations.listByUrl('https://example.com')).rejects.toThrow();
    await expect(httpRepository.annotations.listByResource('res-1')).rejects.toThrow();
  });
});
