import http from 'node:http';
import https from 'node:https';
import net from 'node:net';
import * as cheerio from 'cheerio';
import { validateAndResolveSafeUrl, type ResolvedSafeUrl } from './ssrf.js';

export interface ScrapedMetadata {
  title: string | null;
  description: string | null;
  imageUrl: string | null;
  favicon: string | null;
  siteName: string | null;
  canonicalUrl: string | null;
}

const TRACKING_PARAMS = new Set([
  'utm_source',
  'utm_medium',
  'utm_campaign',
  'utm_term',
  'utm_content',
  'fbclid',
  'gclid',
  'msclkid',
  'mc_eid',
  'ref',
  'ref_src',
]);

const MAX_RESPONSE_SIZE = 1024 * 1024; // 1 MB
const REQUEST_TIMEOUT_MS = 8000; // 8 seconds
const MAX_REDIRECTS = 3;

/**
 * Normalizes URL string and extracts canonical clean domain
 */
export function normalizeUrl(rawUrl: string): { normalizedUrl: string; domain: string } {
  const trimmed = rawUrl.trim();
  const parsed = new URL(trimmed);

  // Normalize protocol & host
  parsed.protocol = parsed.protocol.toLowerCase();
  parsed.hostname = parsed.hostname.toLowerCase();

  // Strip tracking parameters while retaining core query parameters
  const searchParams = new URLSearchParams(parsed.search);
  for (const param of Array.from(searchParams.keys())) {
    if (TRACKING_PARAMS.has(param.toLowerCase())) {
      searchParams.delete(param);
    }
  }
  const cleanSearch = searchParams.toString();
  parsed.search = cleanSearch ? `?${cleanSearch}` : '';

  // Strip trailing slash unless root path
  if (parsed.pathname.length > 1 && parsed.pathname.endsWith('/')) {
    parsed.pathname = parsed.pathname.slice(0, -1);
  }

  // Strip hash / fragment
  parsed.hash = '';

  const domain = parsed.hostname.replace(/^www\./, '');
  return {
    normalizedUrl: parsed.toString(),
    domain,
  };
}

function resolveSafeHttpUrl(raw: string, base: string): string | null {
  try {
    const parsed = new URL(raw, base);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return null;
    }
    return parsed.toString();
  } catch {
    return null;
  }
}

interface PinnedFetchResult {
  status: number;
  location: string | null;
  contentType: string;
  contentLength: number;
  bodyHtml: string | null;
}

/**
 * Performs a single HTTP/HTTPS GET pinned to the already-validated IP address
 * (eliminating DNS rebinding TOCTOU) and immediately destroys sockets on redirect,
 * non-OK, non-HTML, oversized Content-Length, timeout, or streaming byte-cap overflow.
 */
function fetchOncePinned(resolved: ResolvedSafeUrl): Promise<PinnedFetchResult> {
  return new Promise((resolve, reject) => {
    const { url, hostname, pinnedAddress } = resolved;
    const isHttps = url.protocol === 'https:';
    const transport = isHttps ? https : http;
    const port = url.port ? Number.parseInt(url.port, 10) : isHttps ? 443 : 80;
    const pathWithQuery = `${url.pathname || '/'}${url.search || ''}`;

    let settled = false;
    const done = (fn: () => void) => {
      if (settled) return;
      settled = true;
      clearTimeout(timeoutId);
      fn();
    };

    const req = transport.request(
      {
        host: pinnedAddress ? pinnedAddress.address : hostname,
        port,
        path: pathWithQuery,
        method: 'GET',
        ...(isHttps && !net.isIP(hostname) ? { servername: hostname } : {}),
        ...(pinnedAddress
          ? {
              lookup: (_host, opts, cb) => {
                if (opts && opts.all) {
                  cb(null, [{ address: pinnedAddress.address, family: pinnedAddress.family }]);
                } else {
                  cb(null, pinnedAddress.address, pinnedAddress.family);
                }
              },
            }
          : {}),
        headers: {
          Host: url.host,
          'User-Agent':
            'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Safari/537.36 (MindSpace/1.0)',
          Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
          'Accept-Language': 'en-US,en;q=0.9',
          Connection: 'close',
        },
      },
      (res) => {
        const status = res.statusCode ?? 0;
        const locationHeader = res.headers.location;
        const location = Array.isArray(locationHeader) ? (locationHeader[0] ?? null) : (locationHeader ?? null);
        const contentTypeHeader = res.headers['content-type'];
        const contentType = Array.isArray(contentTypeHeader) ? (contentTypeHeader[0] ?? '') : (contentTypeHeader ?? '');
        const contentLengthRaw = Array.isArray(res.headers['content-length'])
          ? res.headers['content-length'][0]
          : res.headers['content-length'];
        const contentLength = Number.parseInt(contentLengthRaw || '0', 10) || 0;

        if ([301, 302, 303, 307, 308].includes(status) && location) {
          res.destroy();
          done(() => resolve({ status, location, contentType, contentLength, bodyHtml: null }));
          return;
        }

        if (status < 200 || status >= 300) {
          res.destroy();
          done(() => resolve({ status, location: null, contentType, contentLength, bodyHtml: null }));
          return;
        }

        const normalizedContentType = contentType.toLowerCase();
        if (
          !normalizedContentType.includes('text/html') &&
          !normalizedContentType.includes('application/xhtml+xml')
        ) {
          res.destroy();
          done(() => resolve({ status, location: null, contentType, contentLength, bodyHtml: null }));
          return;
        }

        if (contentLength > MAX_RESPONSE_SIZE * 5) {
          res.destroy();
          done(() => resolve({ status, location: null, contentType, contentLength, bodyHtml: null }));
          return;
        }

        const chunks: Uint8Array[] = [];
        let totalBytes = 0;

        res.on('data', (chunk: Buffer) => {
          const remaining = MAX_RESPONSE_SIZE - totalBytes;
          if (remaining <= 0) {
            res.destroy();
            return;
          }
          if (chunk.byteLength >= remaining) {
            chunks.push(chunk.subarray(0, remaining));
            totalBytes += remaining;
            res.destroy();
            const bodyHtml = decodeChunksUtf8(chunks, totalBytes);
            done(() => resolve({ status, location: null, contentType, contentLength, bodyHtml }));
            return;
          }
          chunks.push(chunk);
          totalBytes += chunk.byteLength;
        });

        res.on('end', () => {
          const bodyHtml = decodeChunksUtf8(chunks, totalBytes);
          done(() => resolve({ status, location: null, contentType, contentLength, bodyHtml }));
        });

        res.on('error', (err) => {
          if (totalBytes > 0) {
            const bodyHtml = decodeChunksUtf8(chunks, totalBytes);
            done(() => resolve({ status, location: null, contentType, contentLength, bodyHtml }));
          } else {
            done(() => reject(err));
          }
        });
      },
    );

    const timeoutId = setTimeout(() => {
      req.destroy(new Error('Metadata fetch timeout'));
    }, REQUEST_TIMEOUT_MS);

    req.on('error', (err) => {
      done(() => reject(err));
    });

    req.end();
  });
}

function decodeChunksUtf8(chunks: Uint8Array[], totalBytes: number): string {
  const combined = new Uint8Array(totalBytes);
  let offset = 0;
  for (const chunk of chunks) {
    combined.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return new TextDecoder('utf-8', { fatal: false }).decode(combined);
}

/**
 * Safely fetches the HTML content of a target URL respecting SSRF limits,
 * DNS-pinned sockets, redirects, timeout (kept active through body read),
 * immediate socket cleanup, and streaming byte caps.
 */
async function fetchSafeHtml(targetUrl: string): Promise<{ html: string; finalUrl: string } | null> {
  let currentUrl = targetUrl;

  for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
    try {
      const resolved = await validateAndResolveSafeUrl(currentUrl);
      const result = await fetchOncePinned(resolved);

      if ([301, 302, 303, 307, 308].includes(result.status) && result.location) {
        currentUrl = new URL(result.location, currentUrl).toString();
        continue;
      }

      if (result.bodyHtml === null) {
        return null;
      }

      return { html: result.bodyHtml, finalUrl: currentUrl };
    } catch {
      return null;
    }
  }

  return null;
}

/**
 * Extracts OpenGraph, Twitter, and standard metadata from a safe URL
 */
export async function scrapeMetadata(
  urlToScrape: string,
  domain: string,
): Promise<ScrapedMetadata> {
  const fallbackFavicon = `https://www.google.com/s2/favicons?domain=${domain}&sz=64`;

  try {
    const fetched = await fetchSafeHtml(urlToScrape);
    if (!fetched || !fetched.html) {
      return {
        title: null,
        description: null,
        imageUrl: null,
        favicon: fallbackFavicon,
        siteName: domain,
        canonicalUrl: urlToScrape,
      };
    }

    const { html, finalUrl } = fetched;
    const $ = cheerio.load(html);

    // 1. Title Extraction
    const ogTitle = $('meta[property="og:title"]').attr('content')?.trim();
    const twitterTitle = $('meta[name="twitter:title"]').attr('content')?.trim();
    const tagTitle = $('title').first().text().trim();
    const title = ogTitle || twitterTitle || tagTitle || null;

    // 2. Description Extraction
    const ogDesc = $('meta[property="og:description"]').attr('content')?.trim();
    const twitterDesc = $('meta[name="twitter:description"]').attr('content')?.trim();
    const metaDesc = $('meta[name="description"]').attr('content')?.trim();
    const description = ogDesc || twitterDesc || metaDesc || null;

    // 3. Image URL Extraction
    const rawOgImage =
      $('meta[property="og:image"]').attr('content')?.trim() ||
      $('meta[property="og:image:url"]').attr('content')?.trim() ||
      $('meta[name="twitter:image"]').attr('content')?.trim() ||
      $('meta[name="twitter:image:src"]').attr('content')?.trim() ||
      null;

    const imageUrl = rawOgImage ? resolveSafeHttpUrl(rawOgImage, finalUrl) : null;

    // 4. Favicon Extraction
    const rawFavicon =
      $('link[rel~="icon"]').attr('href')?.trim() ||
      $('link[rel="shortcut icon"]').attr('href')?.trim() ||
      $('link[rel="apple-touch-icon"]').attr('href')?.trim() ||
      null;

    const favicon = (rawFavicon && resolveSafeHttpUrl(rawFavicon, finalUrl)) || fallbackFavicon;

    // 5. Site Name & Canonical URL
    const ogSiteName = $('meta[property="og:site_name"]').attr('content')?.trim();
    const siteName = ogSiteName || domain;

    const canonicalHref = $('link[rel="canonical"]').attr('href')?.trim();
    const ogUrl = $('meta[property="og:url"]').attr('content')?.trim();
    const canonicalUrl =
      (canonicalHref || ogUrl)
        ? resolveSafeHttpUrl(canonicalHref || ogUrl || '', finalUrl) || finalUrl
        : finalUrl;

    return {
      title,
      description,
      imageUrl,
      favicon,
      siteName,
      canonicalUrl,
    };
  } catch {
    return {
      title: null,
      description: null,
      imageUrl: null,
      favicon: fallbackFavicon,
      siteName: domain,
      canonicalUrl: urlToScrape,
    };
  }
}
