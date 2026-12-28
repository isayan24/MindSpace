import type { FastifyPluginAsync } from 'fastify';
import { authenticate, requireNotRestricted } from '../auth/index.js';
import { createBoundedRateLimiter } from '../../core/rate-limit/rate-limiter.js';
import type { PresignedUploadBody, SyncBatchBody } from './sync.schema.js';
import * as controller from './sync.controller.js';

const SYNC_BATCH_BODY_LIMIT = 10 * 1024 * 1024; // 10 MiB safety net for large vector canvases
const syncRateLimiter = createBoundedRateLimiter({
  keyPrefix: 'ms:sync-rl',
  maxMemoryEntries: 20_000,
});
const uploadRateLimiter = createBoundedRateLimiter({
  keyPrefix: 'ms:upload-rl',
  maxMemoryEntries: 20_000,
});

function createUserRateLimitHook(limiter: ReturnType<typeof createBoundedRateLimiter>, max: number, scope: string) {
  return async (request: any, reply: any) => {
    const userId = request.user?.id || request.ip || 'unknown';
    const decision = await limiter.consume(`${scope}:${userId}`, 60, max);
    if (!decision.allowed) {
      if (decision.retryAfter) {
        reply.header('Retry-After', String(decision.retryAfter));
      }
      return reply.status(429).send({
        error: {
          code: 'RATE_LIMITED',
          message: 'Too many requests. Please slow down and try again.',
        },
      });
    }
  };
}

export const syncRoutes: FastifyPluginAsync = async (fastify) => {
  fastify.addHook('preHandler', authenticate);

  fastify.post<{ Body: SyncBatchBody }>(
    '/batch',
    {
      bodyLimit: SYNC_BATCH_BODY_LIMIT,
      preHandler: [requireNotRestricted('NO_SYNC'), createUserRateLimitHook(syncRateLimiter, 120, 'batch')],
    },
    controller.batchPush,
  );
  // Keep pull read-only so restricted users don't lose local read access to their own data
  fastify.get(
    '/pull',
    { preHandler: createUserRateLimitHook(syncRateLimiter, 120, 'pull') },
    controller.pullDeltas,
  );
  fastify.post<{ Body: PresignedUploadBody }>(
    '/media/presigned-upload',
    {
      preHandler: [
        requireNotRestricted('NO_SYNC'),
        requireNotRestricted('NO_UPLOADS'),
        createUserRateLimitHook(uploadRateLimiter, 30, 'upload'),
      ],
    },
    controller.presignedUpload,
  );
};
