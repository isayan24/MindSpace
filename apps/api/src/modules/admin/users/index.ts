import type { FastifyPluginAsync } from 'fastify';
import {
  adminBanUserSchema,
  adminRestrictUserSchema,
  adminUnbanUserSchema,
  adminUpdateQuotaSchema,
  adminUpdateRoleSchema,
  adminUsersListQuerySchema,
} from '@mindspace/validation';
import { AppError } from '../../../core/errors/index.js';
import { requireAdminAccess } from '../admin.guard.js';
import {
  banAdminUser,
  getAdminUserDetail,
  listAdminUsers,
  unbanAdminUser,
  updateAdminUserQuotas,
  updateAdminUserRestrictions,
  updateAdminUserRole,
} from './users.service.js';

export const adminUsersRoutes: FastifyPluginAsync = async (fastify) => {
  fastify.get(
    '/users',
    { preHandler: requireAdminAccess('admin:users:read') },
    async (request, reply) => {
      const parsed = adminUsersListQuerySchema.safeParse(request.query);
      if (!parsed.success) {
        throw new AppError('Invalid users query parameters', 400, 'VALIDATION_ERROR', parsed.error.flatten());
      }
      const result = await listAdminUsers(parsed.data, request.adminUser!.role);
      return reply.send(result);
    },
  );

  fastify.get(
    '/users/:userId',
    { preHandler: requireAdminAccess('admin:users:read') },
    async (request, reply) => {
      const { userId } = request.params as { userId: string };
      const detail = await getAdminUserDetail(userId, request.adminUser!.role);
      return reply.send({ data: detail });
    },
  );

  fastify.post(
    '/users/:userId/ban',
    { preHandler: requireAdminAccess('admin:users:ban', { requireStepUp: true }) },
    async (request, reply) => {
      const { userId } = request.params as { userId: string };
      const parsed = adminBanUserSchema.safeParse(request.body);
      if (!parsed.success) {
        throw new AppError('Invalid ban payload', 400, 'VALIDATION_ERROR', parsed.error.flatten());
      }
      const result = await banAdminUser(userId, parsed.data, {
        id: request.adminUser!.id,
        role: request.adminUser!.role,
        request,
      });
      return reply.send({ data: result });
    },
  );

  fastify.post(
    '/users/:userId/unban',
    { preHandler: requireAdminAccess('admin:users:ban') },
    async (request, reply) => {
      const { userId } = request.params as { userId: string };
      const parsed = adminUnbanUserSchema.safeParse(request.body);
      if (!parsed.success) {
        throw new AppError('Invalid unban payload', 400, 'VALIDATION_ERROR', parsed.error.flatten());
      }
      const result = await unbanAdminUser(userId, parsed.data.reason, {
        id: request.adminUser!.id,
        role: request.adminUser!.role,
        request,
      });
      return reply.send({ data: result });
    },
  );

  fastify.patch(
    '/users/:userId/restrictions',
    { preHandler: requireAdminAccess('admin:users:restrict') },
    async (request, reply) => {
      const { userId } = request.params as { userId: string };
      const parsed = adminRestrictUserSchema.safeParse(request.body);
      if (!parsed.success) {
        throw new AppError('Invalid restrictions payload', 400, 'VALIDATION_ERROR', parsed.error.flatten());
      }
      const result = await updateAdminUserRestrictions(userId, parsed.data, {
        id: request.adminUser!.id,
        role: request.adminUser!.role,
        request,
      });
      return reply.send({ data: result });
    },
  );

  fastify.patch(
    '/users/:userId/quotas',
    { preHandler: requireAdminAccess('admin:users:quota') },
    async (request, reply) => {
      const { userId } = request.params as { userId: string };
      const parsed = adminUpdateQuotaSchema.safeParse(request.body);
      if (!parsed.success) {
        throw new AppError('Invalid quota payload', 400, 'VALIDATION_ERROR', parsed.error.flatten());
      }
      const result = await updateAdminUserQuotas(userId, parsed.data, {
        id: request.adminUser!.id,
        role: request.adminUser!.role,
        request,
      });
      return reply.send({ data: result });
    },
  );

  fastify.patch(
    '/users/:userId/role',
    { preHandler: requireAdminAccess('admin:users:role', { requireStepUp: true }) },
    async (request, reply) => {
      const { userId } = request.params as { userId: string };
      const parsed = adminUpdateRoleSchema.safeParse(request.body);
      if (!parsed.success) {
        throw new AppError('Invalid role payload', 400, 'VALIDATION_ERROR', parsed.error.flatten());
      }
      const result = await updateAdminUserRole(userId, parsed.data, {
        id: request.adminUser!.id,
        role: request.adminUser!.role,
        request,
      });
      return reply.send({ data: result });
    },
  );
};
