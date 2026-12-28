import cors from '@fastify/cors';
import type { FastifyInstance } from 'fastify';
import fp from 'fastify-plugin';
import { env } from '../config/env.js';

export function parseOriginList(raw: string): string[] {
  return raw
    .split(',')
    .map((o) => o.trim().replace(/\/$/, ''))
    .filter(Boolean);
}

export function isAdminPath(url: string): boolean {
  const path = url.split('?')[0] || '';
  return (
    path === '/api/admin-auth' ||
    path.startsWith('/api/admin-auth/') ||
    path === '/api/v1/admin' ||
    path.startsWith('/api/v1/admin/')
  );
}

export default fp(async function corsPlugin(fastify: FastifyInstance) {
  const userAllowedOrigins = parseOriginList(env.CORS_ORIGIN);
  const adminAllowedOrigins = parseOriginList(env.ADMIN_ORIGIN);

  // Scoped CORS: admin paths ONLY accept ADMIN_ORIGIN; user paths accept CORS_ORIGIN
  await fastify.register(cors, {
    hook: 'onRequest',
    delegator: (req, cb) => {
      const adminRoute = isAdminPath(req.url);
      cb(null, {
        origin: (origin, originCb) => {
          const normalized = origin?.replace(/\/$/, '');
          if (adminRoute) {
            // Admin endpoints never allow wildcard or regular user web origin in prod
            if (!normalized) {
              // Allow non-browser / server-to-server GET checks; mutations are separately blocked by requireAdminOrigin
              return originCb(null, true);
            }
            if (adminAllowedOrigins.includes(normalized)) {
              return originCb(null, true);
            }
            return originCb(null, false);
          }

          // Existing regular app CORS behavior
          if (!normalized) return originCb(null, true);
          if (
            userAllowedOrigins.includes(normalized) ||
            (env.NODE_ENV !== 'production' && normalized === 'http://localhost:3000')
          ) {
            return originCb(null, true);
          }
          return originCb(null, false);
        },
        credentials: true,
        methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
        allowedHeaders: ['Content-Type', 'Authorization', 'X-Requested-With', 'Cookie'],
        exposedHeaders: ['Set-Cookie'],
      });
    },
  });
});
