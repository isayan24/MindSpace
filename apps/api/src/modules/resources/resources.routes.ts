import type { FastifyPluginAsync } from 'fastify';
import { authenticate, requireNotRestricted } from '../auth/index.js';
import { createBoundedRateLimiter } from '../../core/rate-limit/rate-limiter.js';
import * as controller from './resources.controller.js';

const urlScrapeRateLimiter = createBoundedRateLimiter({
  keyPrefix: 'ms:url-rl',
  maxMemoryEntries: 20_000,
});
const resourceUploadRateLimiter = createBoundedRateLimiter({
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

export const resourceRoutes: FastifyPluginAsync = async (fastify) => {
  fastify.addHook('preHandler', authenticate);

  fastify.get('/resources', controller.listResources);
  fastify.get('/resources/:resourceId', controller.getResource);
  fastify.get('/resources/:resourceId/file', controller.getResourceFile);
  fastify.post(
    '/resources/url',
    {
      preHandler: [
        requireNotRestricted('NO_URL_SCRAPE'),
        createUserRateLimitHook(urlScrapeRateLimiter, 30, 'url'),
      ],
    },
    controller.saveUrl,
  );
  fastify.post('/resources/text', controller.saveText);
  fastify.post(
    '/resources/image',
    {
      preHandler: [
        requireNotRestricted('NO_UPLOADS'),
        createUserRateLimitHook(resourceUploadRateLimiter, 30, 'upload'),
      ],
    },
    controller.saveImage,
  );
  fastify.post(
    '/resources/file',
    {
      preHandler: [
        requireNotRestricted('NO_UPLOADS'),
        createUserRateLimitHook(resourceUploadRateLimiter, 30, 'upload'),
      ],
    },
    controller.saveFile,
  );
  fastify.patch('/resources/:resourceId', controller.updateResource);
  fastify.delete('/resources/:resourceId', controller.deleteResource);
  fastify.post('/resources/:resourceId/move', controller.moveResource);
  fastify.patch('/resources/:resourceId/reorder', controller.reorderResource);
};
