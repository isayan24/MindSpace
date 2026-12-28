import type { FastifyPluginAsync } from 'fastify';
import { getHealth } from './health.controller.js';

export const healthRoutes: FastifyPluginAsync = async (fastify) => {
  fastify.get('/health', getHealth);
};
