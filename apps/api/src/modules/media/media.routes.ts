import type { FastifyPluginAsync } from 'fastify';
import { authenticate, requireNotRestricted } from '../auth/index.js';
import { createBoundedRateLimiter } from '../../core/rate-limit/rate-limiter.js';
import * as controller from './media.controller.js';

const mediaUploadRateLimiter = createBoundedRateLimiter({
  keyPrefix: 'ms:upload-rl',
  maxMemoryEntries: 20_000,
});

export const mediaRoutes: FastifyPluginAsync = async (fastify) => {
  fastify.addHook('preHandler', authenticate);

  fastify.post(
    '/objects',
    {
      preHandler: [
        requireNotRestricted('NO_UPLOADS'),
        async (request, reply) => {
          const userId = request.user?.id || request.ip || 'unknown';
          const decision = await mediaUploadRateLimiter.consume(`upload:${userId}`, 60, 30);
          if (!decision.allowed) {
            if (decision.retryAfter) {
              reply.header('Retry-After', String(decision.retryAfter));
            }
            return reply.status(429).send({
              error: {
                code: 'RATE_LIMITED',
                message: 'Too many uploads. Please slow down and try again.',
              },
            });
          }
        },
      ],
    },
    controller.uploadObject,
  );
  fastify.get('/objects/:objectId/file', controller.getObjectFile);
};
