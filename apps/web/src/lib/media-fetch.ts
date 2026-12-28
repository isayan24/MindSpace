import { API_BASE } from './repository/http-repository';

function getBaseHref(): string | undefined {
  return typeof window !== 'undefined' ? window.location.href : undefined;
}

/**
 * Returns true when `url` shares the same origin as the MindSpace API server.
 * Only MindSpace API URLs should receive session cookies (`include` / `use-credentials`).
 */
export function isApiOriginUrl(url: string): boolean {
  try {
    const base = getBaseHref();
    const targetOrigin = new URL(url, base).origin;
    const apiOrigin = new URL(API_BASE, base).origin;
    return targetOrigin === apiOrigin;
  } catch {
    return false;
  }
}

export function resolveFetchCredentials(url: string): RequestCredentials {
  if (url.startsWith('data:') || url.startsWith('blob:')) {
    return 'omit';
  }
  if (isApiOriginUrl(url)) {
    return 'include';
  }
  if (url.startsWith('http://') || url.startsWith('https://')) {
    return 'omit';
  }
  return 'same-origin';
}

export function resolveImageCrossOrigin(url: string): string | null {
  if (url.startsWith('data:') || url.startsWith('blob:')) {
    return null;
  }
  if (isApiOriginUrl(url)) {
    return 'use-credentials';
  }
  return 'anonymous';
}

/**
 * Shared credential-aware fetch helper for MindSpace media URLs
 * (API endpoints, presigned S3/B2 URLs, third-party CDNs, and `saveme-media://`).
 */
export function fetchMedia(url: string, init?: RequestInit): Promise<Response> {
  return fetch(url, {
    ...init,
    credentials: init?.credentials ?? resolveFetchCredentials(url),
  });
}
