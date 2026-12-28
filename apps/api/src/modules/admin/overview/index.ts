import type { FastifyPluginAsync } from 'fastify';
import { z } from 'zod';
import { requireAdminAccess } from '../admin.guard.js';
import { getAdminVisitsStats } from '../../visits/index.js';
import { getOverviewSummary, getOverviewTrends } from './overview.service.js';

const trendsQuerySchema = z.object({
  range: z.enum(['7d', '30d', '90d']).default('30d'),
});

export const adminOverviewRoutes: FastifyPluginAsync = async (fastify) => {
  fastify.get(
    '/overview/summary',
    { preHandler: requireAdminAccess('admin:overview:read') },
    async (_request, reply) => {
      const summary = await getOverviewSummary();
      return reply.send({ data: summary });
    },
  );

  fastify.get(
    '/overview/trends',
    { preHandler: requireAdminAccess('admin:overview:read') },
    async (request, reply) => {
      const parsed = trendsQuerySchema.safeParse(request.query);
      const range = parsed.success ? parsed.data.range : '30d';
      const days = range === '7d' ? 7 : range === '90d' ? 90 : 30;
      const trends = await getOverviewTrends(days);
      return reply.send({ data: { range, points: trends } });
    },
  );

  fastify.get(
    '/overview/visits',
    { preHandler: requireAdminAccess('admin:overview:read') },
    async (request, reply) => {
      const parsed = trendsQuerySchema.safeParse(request.query);
      const range = parsed.success ? parsed.data.range : '30d';
      const stats = await getAdminVisitsStats(range);
      return reply.send({ data: stats });
    },
  );
};
