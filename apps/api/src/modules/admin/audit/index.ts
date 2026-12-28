import type { FastifyPluginAsync } from 'fastify';
import { prisma } from '@mindspace/db';
import { adminAuditListQuerySchema } from '@mindspace/validation';
import { AppError } from '../../../core/errors/index.js';
import { requireAdminAccess } from '../admin.guard.js';

interface AuditQueryDb {
  adminAuditLog: {
    findMany(args: Record<string, unknown>): Promise<unknown[]>;
    count(args: Record<string, unknown>): Promise<number>;
    findUnique(args: Record<string, unknown>): Promise<unknown | null>;
  };
}

const AUDIT_SELECT = {
  id: true,
  actorId: true,
  actorRole: true,
  action: true,
  targetType: true,
  targetId: true,
  targetUserId: true,
  reason: true,
  beforeState: true,
  afterState: true,
  ipAddress: true,
  userAgent: true,
  requestId: true,
  createdAt: true,
  actor: {
    select: {
      id: true,
      email: true,
      username: true,
      name: true,
      role: true,
    },
  },
};

/**
 * Strictly read-only audit log explorer routes.
 * No PUT / PATCH / DELETE endpoints exist by design.
 */
export const adminAuditRoutes: FastifyPluginAsync = async (fastify) => {
  const db = prisma as unknown as AuditQueryDb;

  fastify.get(
    '/audit',
    { preHandler: requireAdminAccess('admin:audit:read') },
    async (request, reply) => {
      const parsed = adminAuditListQuerySchema.safeParse(request.query);
      if (!parsed.success) {
        throw new AppError('Invalid audit query parameters', 400, 'VALIDATION_ERROR', parsed.error.flatten());
      }

      const { page, limit, actorId, action, targetType, targetId, from, to } = parsed.data;
      const where: Record<string, unknown> = {};
      if (actorId) where.actorId = actorId;
      if (action) where.action = action;
      if (targetType) where.targetType = targetType;
      if (targetId) where.targetId = targetId;
      if (from || to) {
        where.createdAt = {
          ...(from ? { gte: new Date(from) } : {}),
          ...(to ? { lte: new Date(to) } : {}),
        };
      }

      const [items, total] = await Promise.all([
        db.adminAuditLog.findMany({
          where,
          select: AUDIT_SELECT,
          orderBy: { createdAt: 'desc' },
          skip: (page - 1) * limit,
          take: limit,
        }),
        db.adminAuditLog.count({ where }),
      ]);

      return reply.send({
        data: items,
        meta: {
          page,
          limit,
          total,
          hasNextPage: page * limit < total,
        },
      });
    },
  );

  fastify.get(
    '/audit/:id',
    { preHandler: requireAdminAccess('admin:audit:read') },
    async (request, reply) => {
      const { id } = request.params as { id: string };
      const record = await db.adminAuditLog.findUnique({
        where: { id },
        select: AUDIT_SELECT,
      });

      if (!record) {
        throw new AppError('Audit log entry not found', 404, 'NOT_FOUND');
      }

      return reply.send({ data: record });
    },
  );
};
