import type { FastifyPluginAsync } from 'fastify';
import { createBoundedRateLimiter } from '../../core/rate-limit/rate-limiter.js';
import { env } from '../../config/env.js';
import { isLikelyBotUserAgent } from './visits.bot-filter.js';
import { getCachedTotalVisits, recordVisit } from './visits.service.js';

const visitsPostLimiter = createBoundedRateLimiter({
  keyPrefix: 'rl:public_visits_post',
  maxMemoryEntries: 20_000,
});

const visitsGetLimiter = createBoundedRateLimiter({
  keyPrefix: 'rl:public_visits_get',
  maxMemoryEntries: 20_000,
});

// Generous burst cap: legitimate refreshes always count; only scripted flooding is throttled.
const POST_WINDOW_SECONDS = 60;
const POST_MAX_PER_WINDOW = 120;

const GET_WINDOW_SECONDS = 60;
const GET_MAX_PER_WINDOW = 120;

export const publicVisitsRoutes: FastifyPluginAsync = async (fastify) => {
  fastify.post('/visits', async (request, reply) => {
    const decision = await visitsPostLimiter.consume(
      request.ip || 'unknown',
      POST_WINDOW_SECONDS,
      POST_MAX_PER_WINDOW,
    );
    if (!decision.allowed) {
      if (decision.retryAfter) {
        reply.header('Retry-After', String(decision.retryAfter));
      }
      return reply.status(429).send({
        error: {
          code: 'RATE_LIMITED',
          message: 'Too many requests',
        },
      });
    }

    const ua = request.headers['user-agent'];
    if (!isLikelyBotUserAgent(typeof ua === 'string' ? ua : undefined)) {
      await recordVisit();
    }

    return reply.status(202).send({ accepted: true });
  });

  fastify.get('/visits', async (request, reply) => {
    const decision = await visitsGetLimiter.consume(
      request.ip || 'unknown',
      GET_WINDOW_SECONDS,
      GET_MAX_PER_WINDOW,
    );
    if (!decision.allowed) {
      if (decision.retryAfter) {
        reply.header('Retry-After', String(decision.retryAfter));
      }
      return reply.status(429).send({
        error: {
          code: 'RATE_LIMITED',
          message: 'Too many requests',
        },
      });
    }

    const total = await getCachedTotalVisits();
    const maxAge = Math.max(10, env.VISITS_CACHE_TTL_SECONDS);
    reply.header('Cache-Control', `public, max-age=${maxAge}, stale-while-revalidate=${maxAge * 2}`);
    return reply.send({ total });
  });
};
