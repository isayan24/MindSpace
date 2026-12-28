import type { FastifyPluginAsync, FastifyReply, FastifyRequest } from 'fastify';
import { prisma } from '@mindspace/db';
import { ADMIN_ERROR_CODES, isOperatorRole } from '@mindspace/shared';
import { ADMIN_CLIENT_IP_HEADER, adminAuth } from '../../lib/admin-auth.js';
import { env } from '../../config/env.js';
import { parseOriginList } from '../../plugins/cors.js';

const STATE_CHANGING_METHODS = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);
const PUBLIC_ADMIN_AUTH_PATHS = new Set([
  '/api/admin-auth/sign-in/email',
  '/api/admin-auth/sign-in/username',
  '/api/admin-auth/sign-out',
  '/api/admin-auth/two-factor/verify-totp',
  '/api/admin-auth/two-factor/verify-backup-code',
]);

export function normalizeAdminAuthPathname(rawUrl: string): string | null {
  const pathOnly = rawUrl.split('?')[0] || '';
  let decoded: string;
  try {
    decoded = decodeURIComponent(pathOnly);
  } catch {
    return null;
  }
  // Normalize backslashes to forward slashes before splitting/resolving `.` and `..`
  // so `/api/admin-auth/x\..\two-factor\disable` cannot bypass the blocklist.
  const rawSegments = decoded.replace(/\\/g, '/').replace(/\/{2,}/g, '/').split('/');
  const resolved: string[] = [];
  for (const seg of rawSegments) {
    if (!seg || seg === '.') continue;
    if (seg === '..') {
      resolved.pop();
      continue;
    }
    resolved.push(seg);
  }
  return resolved.length === 0 ? '/' : `/${resolved.join('/')}`;
}

function isBlockedAdminAuthPath(pathname: string): boolean {
  // Never expose Better Auth's raw admin plugin endpoints or unguarded user mutations
  if (pathname === '/api/admin-auth/admin' || pathname.startsWith('/api/admin-auth/admin/')) {
    return true;
  }
  if (pathname === '/api/admin-auth/update-user' || pathname === '/api/admin-auth/delete-user') {
    return true;
  }
  if (env.ADMIN_MFA_REQUIRED && pathname === '/api/admin-auth/two-factor/disable') {
    return true;
  }
  return false;
}

const UNTRUSTED_PROXY_IP_HEADERS = new Set([
  'x-forwarded-for',
  'x-real-ip',
  'forwarded',
  'cf-connecting-ip',
  'true-client-ip',
  'x-client-ip',
  ADMIN_CLIENT_IP_HEADER,
]);

export function buildAdminAuthHeaders(request: FastifyRequest): Headers {
  const headers = new Headers();
  for (const [key, value] of Object.entries(request.headers)) {
    const lower = key.toLowerCase();
    // Drop framing headers because Fastify may have already parsed/re-serialized the body,
    // and strip proxy IP headers so only Fastify's trustProxy-evaluated request.ip is trusted.
    if (!value || lower === 'content-length' || lower === 'transfer-encoding' || UNTRUSTED_PROXY_IP_HEADERS.has(lower)) {
      continue;
    }
    if (Array.isArray(value)) {
      for (const v of value) headers.append(key, v);
    } else {
      headers.set(key, value);
    }
  }
  if (request.ip) {
    headers.set(ADMIN_CLIENT_IP_HEADER, request.ip);
  }
  return headers;
}

function extractRequestOrigin(request: FastifyRequest): string | null {
  const origin = request.headers.origin;
  if (typeof origin === 'string' && origin.trim()) {
    return origin.trim().replace(/\/$/, '');
  }
  const referer = request.headers.referer;
  if (typeof referer === 'string' && referer.trim()) {
    try {
      return new URL(referer).origin.replace(/\/$/, '');
    } catch {
      return null;
    }
  }
  return null;
}

export function isAllowedAdminOrigin(request: FastifyRequest, allowedOrigins: string[]): boolean {
  const origin = extractRequestOrigin(request);
  if (!origin) return false;
  return allowedOrigins.includes(origin);
}

/**
 * Isolated Better Auth route handler for `/api/admin-auth/*`.
 * Enforces strict Origin check against ADMIN_ORIGIN on state-changing requests,
 * blocks raw Better Auth `/admin/*` plugin routes, and enforces operator-only / non-revoked sessions.
 */
export const adminAuthRoutes: FastifyPluginAsync = async (fastify) => {
  const allowedOrigins = parseOriginList(env.ADMIN_ORIGIN);

  fastify.all('/api/admin-auth/*', async (request: FastifyRequest, reply: FastifyReply) => {
    // Derive origin from configured BETTER_AUTH_URL before path normalization so spoofed Host
    // headers or malformed URLs cannot diverge between validation and forwarding.
    let url: URL;
    try {
      const configuredOrigin = new URL(env.BETTER_AUTH_URL).origin;
      url = new URL(request.url, configuredOrigin);
      if (url.origin !== configuredOrigin) {
        return reply.status(400).send({
          error: {
            code: 'BAD_REQUEST',
            message: 'Invalid request URL origin.',
          },
        });
      }
    } catch {
      return reply.status(400).send({
        error: {
          code: 'BAD_REQUEST',
          message: 'Invalid request URL.',
        },
      });
    }

    const pathname = normalizeAdminAuthPathname(url.pathname);
    if (pathname === null) {
      return reply.status(400).send({
        error: {
          code: 'BAD_REQUEST',
          message: 'Malformed request path encoding.',
        },
      });
    }

    if (isBlockedAdminAuthPath(pathname)) {
      return reply.status(404).send({
        error: {
          code: 'NOT_FOUND',
          message: 'Endpoint not available.',
        },
      });
    }

    if (STATE_CHANGING_METHODS.has(request.method) && !isAllowedAdminOrigin(request, allowedOrigins)) {
      return reply.status(403).send({
        error: {
          code: ADMIN_ERROR_CODES.INVALID_ORIGIN,
          message: 'Request origin is not permitted for admin authentication.',
        },
      });
    }

    const headers = buildAdminAuthHeaders(request);

    // Reject revoked sessions and non-operator accounts on protected /api/admin-auth/* routes
    if (!PUBLIC_ADMIN_AUTH_PATHS.has(pathname)) {
      const sessionResult = await adminAuth.api.getSession({ headers });
      if (sessionResult?.session?.id && sessionResult?.user?.id) {
        const [dbSession, dbUser] = await Promise.all([
          prisma.session.findUnique({
            where: { id: sessionResult.session.id },
            select: { revokedAt: true, expiresAt: true },
          }),
          prisma.user.findUnique({
            where: { id: sessionResult.user.id },
            select: { role: true, banned: true, banExpires: true },
          }),
        ]);
        const isRevoked = !dbSession || dbSession.revokedAt !== null || dbSession.expiresAt.getTime() <= Date.now();
        const isActiveBan = Boolean(dbUser?.banned && (!dbUser.banExpires || dbUser.banExpires.getTime() > Date.now()));
        if (isRevoked || !dbUser || !isOperatorRole(dbUser.role) || isActiveBan) {
          return reply.status(401).send({
            error: {
              code: ADMIN_ERROR_CODES.SESSION_REVOKED,
              message: 'Admin session is no longer valid.',
            },
          });
        }
      }
    }

    const body = ['GET', 'HEAD'].includes(request.method)
      ? undefined
      : typeof request.body === 'string'
        ? request.body
        : request.body
          ? JSON.stringify(request.body)
          : undefined;

    const webReq = new Request(url.toString(), {
      method: request.method,
      headers,
      body,
    });

    const response = await adminAuth.handler(webReq);

    reply.status(response.status);

    response.headers.forEach((val: string, key: string) => {
      const lower = key.toLowerCase();
      if (!lower.startsWith('access-control-') && lower !== 'set-cookie') {
        reply.header(key, val);
      }
    });

    const anyHeaders = response.headers as unknown as { getSetCookie?: () => string[] };
    if (typeof anyHeaders.getSetCookie === 'function') {
      const setCookies = anyHeaders.getSetCookie();
      if (setCookies && setCookies.length > 0) {
        reply.header('set-cookie', setCookies);
      }
    }

    const text = await response.text();
    return reply.send(text);
  });
};
