import type { FastifyPluginAsync } from 'fastify';
import { adminRevokeSessionSchema, adminSessionsListQuerySchema } from '@mindspace/validation';
import { AppError } from '../../../core/errors/index.js';
import { requireAdminAccess } from '../admin.guard.js';
import {
  listActiveAdminSessions,
  revokeAllUserSessions,
  revokeSingleSession,
} from './sessions.service.js';

export const adminSessionsRoutes: FastifyPluginAsync = async (fastify) => {
  fastify.get(
    '/sessions',
    { preHandler: requireAdminAccess('admin:sessions:read') },
    async (request, reply) => {
      const parsed = adminSessionsListQuerySchema.safeParse(request.query);
      if (!parsed.success) {
        throw new AppError('Invalid sessions query parameters', 400, 'VALIDATION_ERROR', parsed.error.flatten());
      }
      const result = await listActiveAdminSessions(parsed.data);
      return reply.send(result);
    },
  );

  fastify.post(
    '/sessions/:sessionId/revoke',
    { preHandler: requireAdminAccess('admin:sessions:revoke') },
    async (request, reply) => {
      const { sessionId } = request.params as { sessionId: string };
      const parsed = adminRevokeSessionSchema.safeParse(request.body);
      if (!parsed.success) {
        throw new AppError('Invalid revoke payload', 400, 'VALIDATION_ERROR', parsed.error.flatten());
      }
      const result = await revokeSingleSession(sessionId, parsed.data.reason, {
        id: request.adminUser!.id,
        role: request.adminUser!.role,
        request,
      });
      return reply.send({ data: result });
    },
  );

  fastify.post(
    '/users/:userId/sessions/revoke-all',
    { preHandler: requireAdminAccess('admin:sessions:revoke') },
    async (request, reply) => {
      const { userId } = request.params as { userId: string };
      const parsed = adminRevokeSessionSchema.safeParse(request.body);
      if (!parsed.success) {
        throw new AppError('Invalid revoke-all payload', 400, 'VALIDATION_ERROR', parsed.error.flatten());
      }
      const result = await revokeAllUserSessions(userId, parsed.data.reason, {
        id: request.adminUser!.id,
        role: request.adminUser!.role,
        request,
      });
      return reply.send({ data: result });
    },
  );
};
