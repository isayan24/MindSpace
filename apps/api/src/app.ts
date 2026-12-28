import Fastify, { FastifyInstance, FastifyServerOptions, FastifyError } from 'fastify';
import helmet from '@fastify/helmet';
import cookie from '@fastify/cookie';
import multipart from '@fastify/multipart';
import corsPlugin from './plugins/cors.js';
import sensiblePlugin from './plugins/sensible.js';
import { healthRoutes } from './modules/health/index.js';
import { authRoutes } from './modules/auth/index.js';
import { workspaceRoutes } from './modules/workspaces/index.js';
import { nodeRoutes } from './modules/nodes/index.js';
import { resourceRoutes } from './modules/resources/index.js';
import { batchRoutes } from './modules/batch/index.js';
import { syncRoutes } from './modules/sync/index.js';
import { mediaRoutes } from './modules/media/index.js';
import { userRoutes } from './modules/users/index.js';
import { publicVisitsRoutes } from './modules/visits/index.js';
import { adminAuthRoutes, adminRoutes } from './modules/admin/index.js';
import { env } from './config/env.js';
import { AppError } from './core/errors/index.js';

// Enable JSON serialization of native BigInt values (e.g. from Prisma Object.sizeBytes)
if (!('toJSON' in BigInt.prototype)) {
  Object.defineProperty(BigInt.prototype, 'toJSON', {
    value: function () {
      const num = Number(this);
      return Number.isSafeInteger(num) ? num : this.toString();
    },
    writable: true,
    configurable: true,
  });
}

export const LOGGER_REDACT_PATHS = [
  'req.headers.authorization',
  'req.headers.cookie',
  'res.headers["set-cookie"]',
  '*.password',
  '*.token',
  '*.accessToken',
  '*.refreshToken',
  '*.idToken',
  '*.secret',
  '*.totpSecret',
  '*.backupCodes',
];

export function parseTrustProxy(raw?: string): boolean | string[] {
  if (!raw) return false;
  const trimmed = raw.trim();
  const lower = trimmed.toLowerCase();
  if (!trimmed || lower === 'false' || trimmed === '0' || lower === 'true' || /^\d+$/.test(trimmed)) {
    // Reject blind true and numeric hop counts uniformly so Fastify and adminAuth share the exact same trust boundary
    return false;
  }
  const entries = trimmed
    .split(',')
    .map((entry) => entry.trim())
    .filter(Boolean);
  return entries.length > 0 ? entries : false;
}

export async function buildApp(opts: FastifyServerOptions = {}): Promise<FastifyInstance> {
  const isDev = env.NODE_ENV === 'development';

  const app = Fastify({
    trustProxy: parseTrustProxy(env.TRUST_PROXY),
    logger: {
      level: isDev ? 'debug' : 'info',
      redact: {
        paths: LOGGER_REDACT_PATHS,
        censor: '[Redacted]',
      },
      transport: isDev
        ? {
            target: 'pino-pretty',
            options: {
              colorize: true,
              translateTime: 'HH:MM:ss Z',
              ignore: 'pid,hostname',
            },
          }
        : undefined,
    },
    ...opts,
  });

  // Core Security & Utilities
  await app.register(helmet, {
    contentSecurityPolicy: env.NODE_ENV === 'production',
    crossOriginResourcePolicy: { policy: 'cross-origin' },
    crossOriginOpenerPolicy: { policy: 'same-origin-allow-popups' },
  });
  await app.register(cookie, {
    secret: env.SESSION_SECRET,
  });
  await app.register(corsPlugin);
  await app.register(sensiblePlugin);
  await app.register(multipart, {
    limits: {
      fileSize: 50 * 1024 * 1024, // 50 MB (matches MAX_DOCUMENT_SIZE_BYTES; images enforce 25 MB in service)
      files: 1,
    },
  });

  // Allow empty bodies even if client sends Content-Type: application/json
  app.addContentTypeParser(
    'application/json',
    { parseAs: 'string' },
    (_req, body, done) => {
      if (typeof body === 'string' && body.trim() === '') {
        done(null, undefined);
        return;
      }
      try {
        done(null, JSON.parse(body as string));
      } catch (err) {
        done(err as Error, undefined);
      }
    },
  );

  // Global Error Handler conforming to API Spec
  app.setErrorHandler((error: FastifyError | AppError | Error, _request, reply) => {
    app.log.error(error);

    if (error instanceof AppError) {
      return reply.status(error.statusCode).send({
        error: {
          code: error.code,
          message: error.message,
          ...(error.details !== undefined ? { details: error.details } : {}),
        },
      });
    }

    const fastifyErr = error as FastifyError;
    const statusCode = fastifyErr.statusCode ?? 500;
    const response = {
      error: {
        code: fastifyErr.code ?? (statusCode === 500 ? 'INTERNAL_SERVER_ERROR' : 'ERROR'),
        message:
          statusCode === 500 && env.NODE_ENV === 'production'
            ? 'Internal Server Error'
            : error.message,
      },
    };

    return reply.status(statusCode).send(response);
  });

  // Fallback for root GET /: Redirect query errors or visits to the frontend client
  app.get('/', async (request, reply) => {
    const error = (request.query as { error?: string })?.error;
    const clientOrigin = env.CORS_ORIGIN.split(',')[0]?.trim() || 'http://localhost:3000';
    if (error) {
      return reply.redirect(`${clientOrigin}/login?error=${encodeURIComponent(error)}`);
    }
    return reply.redirect(`${clientOrigin}/`);
  });

  // Register Feature Modules
  await app.register(healthRoutes);
  await app.register(authRoutes);
  await app.register(adminAuthRoutes);
  await app.register(workspaceRoutes, { prefix: '/api/v1/workspaces' });
  await app.register(nodeRoutes, { prefix: '/api/v1' });
  await app.register(resourceRoutes, { prefix: '/api/v1' });
  await app.register(batchRoutes, { prefix: '/api/v1' });
  await app.register(syncRoutes, { prefix: '/api/v1/sync' });
  await app.register(mediaRoutes, { prefix: '/api/v1/media' });
  await app.register(userRoutes, { prefix: '/api/v1/users' });
  await app.register(publicVisitsRoutes, { prefix: '/api/v1/public' });
  await app.register(adminRoutes, { prefix: '/api/v1/admin' });

  return app;
}
