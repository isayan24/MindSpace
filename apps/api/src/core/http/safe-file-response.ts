import type { FastifyReply } from 'fastify';

const DANGEROUS_INLINE_MIME_TYPES = new Set([
  'text/html',
  'application/xhtml+xml',
  'image/svg+xml',
  'text/javascript',
  'application/javascript',
  'application/x-javascript',
  'text/xml',
  'application/xml',
  'text/xsl',
  'application/xslt+xml',
  'application/x-httpd-php',
]);

const DANGEROUS_EXTENSIONS = [
  '.html',
  '.htm',
  '.shtml',
  '.xhtml',
  '.mht',
  '.mhtml',
  '.svg',
  '.svgz',
  '.js',
  '.mjs',
  '.cjs',
  '.xml',
  '.xsl',
  '.xslt',
];

export function isUnsafeInlineFile(mimeType: string, filename: string): boolean {
  const normalizedMime = (mimeType || '').split(';')[0]?.trim().toLowerCase() || '';
  if (DANGEROUS_INLINE_MIME_TYPES.has(normalizedMime)) {
    return true;
  }
  const lowerName = (filename || '').toLowerCase();
  return DANGEROUS_EXTENSIONS.some((ext) => lowerName.endsWith(ext));
}

/**
 * Applies hardened response headers for serving user-uploaded files.
 * Always sets `X-Content-Type-Options: nosniff` and a strict sandbox CSP,
 * and forces `Content-Disposition: attachment` for active/scriptable content types.
 */
export function applySafeFileHeaders(
  reply: FastifyReply,
  options: {
    mimeType?: string | null;
    filename: string;
    contentLength?: number;
  },
): void {
  const contentType = (options.mimeType || 'application/octet-stream').toLowerCase();
  const forceAttachment = isUnsafeInlineFile(contentType, options.filename);
  const disposition = forceAttachment ? 'attachment' : 'inline';

  reply.header('Content-Type', contentType);
  reply.header('X-Content-Type-Options', 'nosniff');
  reply.header('Content-Security-Policy', "sandbox; default-src 'none'");
  reply.header('Cache-Control', 'private, max-age=86400');
  const encodedFilename = encodeURIComponent(options.filename);
  const asciiFilename = options.filename.replace(/[^\x20-\x7E]/g, '_').replace(/["\\]/g, '_');
  reply.header(
    'Content-Disposition',
    `${disposition}; filename="${asciiFilename}"; filename*=UTF-8''${encodedFilename}`,
  );
  if (options.contentLength !== undefined) {
    reply.header('Content-Length', options.contentLength);
  }
}
