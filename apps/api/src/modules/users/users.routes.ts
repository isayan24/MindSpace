import type { FastifyPluginAsync } from 'fastify';
import { authenticate } from '../auth/index.js';
import * as controller from './users.controller.js';

export const userRoutes: FastifyPluginAsync = async (fastify) => {
  fastify.addHook('preHandler', authenticate);

  fastify.get('/me/profile', controller.getProfile);
  fastify.delete('/me/sessions/:sessionId', controller.revokeSession);
  fastify.post('/me/sessions/revoke-others', controller.revokeOtherSessions);
  fastify.get('/me/preferences', controller.getPreferences);
  fastify.patch('/me/preferences', controller.updatePreferences);
};
