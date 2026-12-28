import type { FastifyPluginAsync } from 'fastify';
import { authenticate } from '../auth/index.js';
import * as controller from './batch.controller.js';

export const batchRoutes: FastifyPluginAsync = async (fastify) => {
  fastify.addHook('preHandler', authenticate);

  fastify.post('/batch/move', controller.batchMove);
  fastify.post('/batch/delete', controller.batchDelete);
};
