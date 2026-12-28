import { describe, it, expect } from 'vitest';
import { resolveFetchCredentials, resolveImageCrossOrigin } from './media-fetch';
import { API_BASE } from './repository/http-repository';

describe('media-fetch URL policy', () => {
  it('sends credentials only to the MindSpace API origin', () => {
    const apiMediaUrl = `${API_BASE}/resources/abc/file`;
    expect(resolveFetchCredentials(apiMediaUrl)).toBe('include');
    expect(resolveImageCrossOrigin(apiMediaUrl)).toBe('use-credentials');
  });

  it('omits credentials and uses anonymous CORS for presigned S3/external URLs', () => {
    const s3Url = 'https://s3.eu-central-003.backblazeb2.com/bucket/file.txt?X-Amz-Signature=abc';
    expect(resolveFetchCredentials(s3Url)).toBe('omit');
    expect(resolveImageCrossOrigin(s3Url)).toBe('anonymous');
  });

  it('uses same-origin fetch and anonymous CORS for saveme-media protocol URLs', () => {
    const desktopUrl = 'saveme-media://obj-123';
    expect(resolveFetchCredentials(desktopUrl)).toBe('same-origin');
    expect(resolveImageCrossOrigin(desktopUrl)).toBe('anonymous');
  });

  it('omits credentials and crossOrigin for data/blob URLs', () => {
    expect(resolveFetchCredentials('data:text/plain;base64,aGVsbG8=')).toBe('omit');
    expect(resolveImageCrossOrigin('data:image/png;base64,abc')).toBeNull();
    expect(resolveFetchCredentials('blob:http://localhost:3000/123')).toBe('omit');
    expect(resolveImageCrossOrigin('blob:http://localhost:3000/123')).toBeNull();
  });
});
