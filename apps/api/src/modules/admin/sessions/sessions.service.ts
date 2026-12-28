import type { FastifyRequest } from 'fastify';
import { prisma, type Prisma } from '@mindspace/db';
import type { AdminRole } from '@mindspace/shared';
import { AppError } from '../../../core/errors/index.js';
import { invalidateSessionAccess, invalidateUserAccess } from '../../auth/session-access.cache.js';
import { writeAuditLog } from '../admin.audit.js';
import { assertCanModerateTarget, assertNotSelfAction } from '../users/users.policy.js';

export interface ListSessionsParams {
  page: number;
  limit: number;
  userId?: string;
  ipAddress?: string;
  expiringSoon?: 'true' | 'false';
}

interface ActorMeta {
  id: string;
  role: AdminRole;
  request: FastifyRequest;
}

export async function listActiveAdminSessions(params: ListSessionsParams) {
  const now = new Date();
  const where: Prisma.SessionWhereInput = {
    revokedAt: null,
    expiresAt:
      params.expiringSoon === 'true'
        ? { gt: now, lte: new Date(now.getTime() + 24 * 60 * 60 * 1000) }
        : { gt: now },
  };
  if (params.userId) where.userId = params.userId;
  if (params.ipAddress) where.ipAddress = { contains: params.ipAddress, mode: 'insensitive' };

  const [sessions, total] = await Promise.all([
    prisma.session.findMany({
      where,
      // Explicitly omit `token` — never expose raw session tokens to the admin UI
      select: {
        id: true,
        userId: true,
        ipAddress: true,
        userAgent: true,
        createdAt: true,
        updatedAt: true,
        expiresAt: true,
        lastVerifiedAt: true,
        user: {
          select: {
            id: true,
            email: true,
            username: true,
            name: true,
            role: true,
            banned: true,
          },
        },
      },
      orderBy: { updatedAt: 'desc' },
      skip: (params.page - 1) * params.limit,
      take: params.limit,
    }),
    prisma.session.count({ where }),
  ]);

  return {
    data: sessions,
    meta: {
      page: params.page,
      limit: params.limit,
      total,
      hasNextPage: params.page * params.limit < total,
    },
  };
}

export async function revokeSingleSession(sessionId: string, reason: string, actor: ActorMeta) {
  const result = await prisma.$transaction(async (tx) => {
    const targetSession = await tx.session.findUnique({
      where: { id: sessionId },
      select: {
        id: true,
        userId: true,
        revokedAt: true,
        ipAddress: true,
        user: { select: { role: true } },
      },
    });

    if (!targetSession) throw new AppError('Session not found.', 404, 'NOT_FOUND');

    assertNotSelfAction(actor.id, targetSession.userId, 'revoke a session of');
    assertCanModerateTarget(actor.role, targetSession.user.role);

    if (targetSession.revokedAt) {
      return { sessionId, alreadyRevoked: true, auditLogId: null };
    }

    await tx.session.update({
      where: { id: sessionId },
      data: { revokedAt: new Date() },
    });

    const audit = await writeAuditLog(
      {
        actorId: actor.id,
        actorRole: actor.role,
        action: 'session.revoke',
        targetType: 'session',
        targetId: sessionId,
        targetUserId: targetSession.userId,
        reason,
        beforeState: { revokedAt: null, ipAddress: targetSession.ipAddress },
        afterState: { revoked: true },
        request: actor.request,
      },
      tx,
    );

    return { sessionId, alreadyRevoked: false, auditLogId: audit.id };
  });
  await invalidateSessionAccess(sessionId);
  return result;
}

export async function revokeAllUserSessions(targetUserId: string, reason: string, actor: ActorMeta) {
  assertNotSelfAction(actor.id, targetUserId, 'force logout');

  const txResult = await prisma.$transaction(async (tx) => {
    const target = await tx.user.findUnique({
      where: { id: targetUserId },
      select: { id: true, role: true },
    });
    if (!target) throw new AppError('User not found.', 404, 'NOT_FOUND');

    assertCanModerateTarget(actor.role, target.role);

    const result = await tx.session.updateMany({
      where: { userId: targetUserId, revokedAt: null },
      data: { revokedAt: new Date() },
    });

    const audit = await writeAuditLog(
      {
        actorId: actor.id,
        actorRole: actor.role,
        action: 'session.revoke_all',
        targetType: 'user',
        targetId: targetUserId,
        targetUserId,
        reason,
        beforeState: { activeSessionsRevoked: result.count },
        afterState: { activeSessionsRemaining: 0 },
        request: actor.request,
      },
      tx,
    );

    return { userId: targetUserId, sessionsRevoked: result.count, auditLogId: audit.id };
  });
  await invalidateUserAccess(targetUserId);
  return txResult;
}
