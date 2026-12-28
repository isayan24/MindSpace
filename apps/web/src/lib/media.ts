import { API_BASE } from './repository/http-repository';
import type { ResourceItem } from './repository/types';

/**
 * Resolves a media resource URL based on the runtime environment (desktop vs web).
 * On Desktop: resolves to the privileged `saveme-media://<objectId>` scheme for zero-latency local caching.
 * On Web: resolves to the absolute backend API file stream or S3 presigned URL.
 */
export function resolveMediaUrl(
  resource:
    | Pick<ResourceItem, 'id' | 'type' | 'url' | 'objectId'>
    | { id?: string; type?: string; url?: string | null; objectId?: string | null }
    | null
    | undefined
): string | null {
  if (!resource) return null;

  const isDesktop = typeof window !== 'undefined' && Boolean(window.mindSpaceDesktop?.isDesktop);

  if (isDesktop) {
    // If already a saveme-media protocol URL
    if (resource.url?.startsWith('saveme-media://')) {
      return resource.url;
    }

    // For image resources on desktop, route through saveme-media with objectId or resource id
    // This allows the Electron protocol handler to serve from local disk or lazy-cache from server
    if (resource.objectId) {
      return `saveme-media://${resource.objectId}`;
    }
    if ((resource.type === 'IMAGE' || resource.type === 'FILE') && resource.id) {
      return `saveme-media://${resource.id}`;
    }

    // If external absolute URL (http/https/blob/data)
    if (
      resource.url &&
      (resource.url.startsWith('http://') ||
        resource.url.startsWith('https://') ||
        resource.url.startsWith('blob:') ||
        resource.url.startsWith('data:'))
    ) {
      return resource.url;
    }

    // Relative API URL e.g. /api/v1/resources/...
    if (resource.url?.startsWith('/')) {
      return `${API_BASE.replace('/api/v1', '')}${resource.url}`;
    }

    return resource.url || null;
  }

  // Web Browser environment:
  // If already a saveme-media protocol URL, fall back to Fastify file stream
  if (resource.url?.startsWith('saveme-media://')) {
    if (resource.id) {
      return `${API_BASE}/resources/${resource.id}/file`;
    }
    const extractedId = resource.url.replace(/^saveme-media:\/\//, '').replace(/^\//, '');
    if (extractedId) {
      return `${API_BASE}/media/objects/${extractedId}/file`;
    }
  }

  if (!resource.url) {
    if (resource.id && (resource.type === 'IMAGE' || resource.type === 'FILE')) {
      return `${API_BASE}/resources/${resource.id}/file`;
    }
    return null;
  }

  // Absolute HTTP/HTTPS, blob, or data URLs
  if (
    resource.url.startsWith('http://') ||
    resource.url.startsWith('https://') ||
    resource.url.startsWith('blob:') ||
    resource.url.startsWith('data:')
  ) {
    return resource.url;
  }

  // Relative API URL e.g. /api/v1/resources/...
  if (resource.url.startsWith('/')) {
    return `${API_BASE.replace('/api/v1', '')}${resource.url}`;
  }

  return resource.url;
}

/**
 * Robustly resolves the file extension for a resource from metadata, original filename,
 * title, or mimeType, avoiding corruption from internal custom URI schemes.
 */
export function getFileExtension(resource: ResourceItem | null | undefined): string {
  if (!resource) return '';

  let meta = resource.metadata;
  if (typeof meta === 'string') {
    try {
      meta = JSON.parse(meta);
    } catch {
      meta = {};
    }
  }
  const safeMeta = (meta || {}) as Record<string, any>;

  // 1. Explicit extension stored in metadata
  if (typeof safeMeta.extension === 'string' && safeMeta.extension.trim()) {
    return safeMeta.extension.trim().toLowerCase();
  }

  // 2. originalFilename in metadata
  if (typeof safeMeta.originalFilename === 'string' && safeMeta.originalFilename.includes('.')) {
    const ext = safeMeta.originalFilename.split('.').pop()?.trim().toLowerCase();
    if (ext && ext.length <= 8) return ext;
  }

  // 3. filename in resource title
  if (resource.title && resource.title.includes('.')) {
    const ext = resource.title.split('.').pop()?.trim().toLowerCase();
    if (ext && ext.length <= 8) return ext;
  }

  // 4. resource.url ONLY if it's a real file URL and not a custom internal saveme scheme
  if (
    resource.url &&
    !resource.url.startsWith('saveme-media://') &&
    !resource.url.startsWith('/api/')
  ) {
    const cleanUrl = resource.url.split('?')[0].split('#')[0];
    if (cleanUrl.includes('.')) {
      const ext = cleanUrl.split('.').pop()?.trim().toLowerCase();
      if (ext && ext.length <= 8) return ext;
    }
  }

  // 5. Deduce from mimeType
  const mime = (resource.mimeType || safeMeta.mimeType || '').toLowerCase();
  if (mime === 'application/pdf') return 'pdf';
  if (mime === 'application/json' || mime === 'text/json') return 'json';
  if (mime === 'text/markdown') return 'md';
  if (mime === 'text/plain') return 'txt';
  if (mime === 'text/csv') return 'csv';
  if (mime.includes('spreadsheet') || mime.includes('excel')) return 'xlsx';
  if (mime.includes('wordprocessingml') || mime.includes('msword')) return 'docx';
  if (mime.includes('presentationml') || mime.includes('powerpoint')) return 'pptx';
  if (mime === 'application/zip') return 'zip';
  if (mime === 'image/png') return 'png';
  if (mime === 'image/jpeg') return 'jpg';
  if (mime === 'image/webp') return 'webp';
  if (mime === 'image/svg+xml') return 'svg';

  return '';
}

/**
 * Returns a human-friendly domain or type badge string (e.g. "PDF", "JSON", "docs.google.com").
 * Never displays internal UUIDs from saveme-media:// schemes.
 */
export function getResourceDomainOrBadge(resource: ResourceItem | null | undefined): string {
  if (!resource) return '';

  if (resource.type === 'FILE') {
    const ext = getFileExtension(resource);
    return ext ? ext.toUpperCase() : 'FILE';
  }

  if (resource.type === 'IMAGE') {
    const ext = getFileExtension(resource);
    return ext && ext !== 'file' ? ext.toUpperCase() : 'IMAGE';
  }

  if (resource.type === 'TEXT') {
    return 'NOTE';
  }

  // For URL / bookmarks: check resource.domain first
  if (resource.domain && !resource.domain.includes('saveme-media')) {
    return resource.domain;
  }

  // Extract hostname from real external URLs
  if (
    resource.url &&
    !resource.url.startsWith('saveme-media://') &&
    !resource.url.startsWith('/api/')
  ) {
    try {
      return new URL(resource.url).hostname.replace(/^www\./, '');
    } catch {
      return '';
    }
  }

  return '';
}
