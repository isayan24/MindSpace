import type { FastifyPluginAsync, FastifyRequest, FastifyReply } from 'fastify';
import crypto from 'node:crypto';
import { auth } from '../../lib/auth.js';
import { env } from '../../config/env.js';
import { createBoundedRateLimiter } from '../../core/rate-limit/rate-limiter.js';

const publicAuthRateLimiter = createBoundedRateLimiter({
  keyPrefix: 'ms:auth-rl',
  maxMemoryEntries: 20_000,
});

declare module 'fastify' {
  interface FastifyRequest {
    user?: typeof auth.$Infer.Session.user;
    session?: typeof auth.$Infer.Session.session;
  }
}

export const authRoutes: FastifyPluginAsync = async (fastify) => {
  // Endpoint specifically for desktop loopback handoff
  fastify.get('/api/auth/desktop-cookie', async (request: FastifyRequest, reply: FastifyReply) => {
    const rawCookies = request.headers.cookie;
    if (!rawCookies) {
      return reply.status(401).send({ error: 'No session cookie provided' });
    }

    const headers = new Headers();
    headers.set('cookie', rawCookies);

    const session = await auth.api.getSession({
      headers,
    });

    if (!session?.session?.token) {
      return reply.status(401).send({ error: 'Unauthorized' });
    }

    // Candidate session cookie names in order of preference
    const isHttps = env.BETTER_AUTH_URL.startsWith('https://');
    const defaultCookieName = isHttps
      ? '__Secure-mindspace.session_token'
      : 'mindspace.session_token';

    const candidateNames = [
      defaultCookieName,
      '__Secure-mindspace.session_token',
      'mindspace.session_token',
      '__Secure-better-auth.session_token',
      'better-auth.session_token',
    ];

    let cookieName = defaultCookieName;
    let cookieValue: string | undefined;

    // Try to find the exact cookie already signed by Better Auth from the request headers
    const cookiePairs = rawCookies.split(';').map((c) => c.trim());
    for (const name of candidateNames) {
      const match = cookiePairs.find((pair) => pair.startsWith(`${name}=`));
      if (match) {
        cookieName = name;
        const rawVal = match.substring(name.length + 1);
        try {
          cookieValue = decodeURIComponent(rawVal);
        } catch {
          cookieValue = undefined;
        }
        break;
      }
    }

    // Fallback: sign the token using standard base64 HMAC SHA-256 (matching better-call's verifySignature)
    if (!cookieValue) {
      const secret = env.BETTER_AUTH_SECRET || env.SESSION_SECRET;
      const hmac = crypto.createHmac('sha256', secret).update(session.session.token).digest('base64');
      cookieValue = `${session.session.token}.${hmac}`;
    }

    return reply.send({
      cookieName,
      cookieValue,
      token: session.session.token,
      expiresAt: session.session.expiresAt,
    });
  });

  fastify.all('/api/auth/*', async (request: FastifyRequest, reply: FastifyReply) => {
    let url: URL;
    try {
      const configuredOrigin = new URL(env.BETTER_AUTH_URL).origin;
      url = new URL(request.url, configuredOrigin);
      if (url.origin !== configuredOrigin) {
        return reply.status(400).send({ error: 'Invalid request URL' });
      }
    } catch {
      return reply.status(400).send({ error: 'Invalid request URL' });
    }

    if (
      request.method === 'POST' &&
      (url.pathname.startsWith('/api/auth/sign-in') ||
        url.pathname.startsWith('/api/auth/sign-up') ||
        url.pathname.startsWith('/api/auth/request-password-reset'))
    ) {
      const decision = await publicAuthRateLimiter.consume(
        `${request.ip || 'unknown'}:${url.pathname}`,
        60,
        20,
      );
      if (!decision.allowed) {
        if (decision.retryAfter) {
          reply.header('Retry-After', String(decision.retryAfter));
        }
        return reply.status(429).send({
          error: {
            code: 'RATE_LIMITED',
            message: 'Too many authentication attempts. Please try again shortly.',
          },
        });
      }
    }

    const headers = new Headers();
    for (const [key, value] of Object.entries(request.headers)) {
      const lower = key.toLowerCase();
      if (!value || lower === 'content-length' || lower === 'transfer-encoding') continue;
      if (Array.isArray(value)) {
        for (const v of value) headers.append(key, v);
      } else {
        headers.set(key, value);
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

    const response = await auth.handler(webReq);

    reply.status(response.status);

    response.headers.forEach((val: string, key: string) => {
      // Don't override headers that Fastify CORS & Helmet manage, and handle Set-Cookie via getSetCookie()
      const lower = key.toLowerCase();
      if (!lower.startsWith('access-control-') && lower !== 'set-cookie') {
        reply.header(key, val);
      }
    });

    // Handle Set-Cookie array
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
