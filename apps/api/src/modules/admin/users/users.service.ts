import type { FastifyRequest } from 'fastify';
import { prisma, type Prisma } from '@mindspace/db';
import type { AdminRole, UserRestriction } from '@mindspace/shared';
import { AppError } from '../../../core/errors/index.js';
import { invalidateUserAccess } from '../../auth/session-access.cache.js';
import { writeAuditLog } from '../admin.audit.js';
import {
  assertCanAssignRole,
  assertCanManageUserQuotas,
  assertCanModerateTarget,
  assertNotLastSuperAdmin,
  assertNotSelfAction,
  maskEmailForViewer,
} from './users.policy.js';

export interface ListUsersParams {
  page: number;
  limit: number;
  search?: string;
  role?: AdminRole;
  banned?: 'true' | 'false';
  restricted?: 'true' | 'false';
  verified?: 'true' | 'false';
  sortBy: 'createdAt' | 'lastActiveAt' | 'email' | 'name';
  sortOrder: 'asc' | 'desc';
}

export interface ActorMeta {
  id: string;
  role: AdminRole;
  request: FastifyRequest;
}

const SAFE_USER_SELECT = {
  id: true,
  email: true,
  username: true,
  name: true,
  emailVerified: true,
  image: true,
  role: true,
  banned: true,
  banReason: true,
  banExpires: true,
  restrictions: true,
  restrictionReason: true,
  restrictedAt: true,
  storageQuotaBytes: true,
  storageUsedBytes: true,
  workspaceLimit: true,
  twoFactorEnabled: true,
  lastActiveAt: true,
  createdAt: true,
  updatedAt: true,
} satisfies Prisma.UserSelect;

function isActivelyBannedAt(banned: boolean, banExpires: Date | null, now: Date): boolean {
  return banned && (!banExpires || banExpires.getTime() > now.getTime());
}

export async function listAdminUsers(params: ListUsersParams, actorRole: AdminRole) {
  const where: Prisma.UserWhereInput = {};

  if (params.search) {
    const q = params.search.trim();
    where.OR = [
      { email: { contains: q, mode: 'insensitive' } },
      { name: { contains: q, mode: 'insensitive' } },
      { username: { contains: q, mode: 'insensitive' } },
      ...(q.length >= 8 ? [{ id: { equals: q } }] : []),
    ];
  }
  if (params.role) where.role = params.role;
  if (params.banned !== undefined) {
    const now = new Date();
    if (params.banned === 'true') {
      where.AND = [
        { banned: true },
        { OR: [{ banExpires: null }, { banExpires: { gt: now } }] },
      ];
    } else {
      // Preserve any search OR clause by putting the ban condition inside AND
      where.AND = [
        {
          OR: [
            { banned: false },
            { AND: [{ banned: true }, { banExpires: { lte: now } }] },
          ],
        },
      ];
    }
  }
  if (params.restricted !== undefined) {
    where.restrictions = params.restricted === 'true' ? { isEmpty: false } : { isEmpty: true };
  }
  if (params.verified !== undefined) where.emailVerified = params.verified === 'true';

  const [users, total] = await Promise.all([
    prisma.user.findMany({
      where,
      select: {
        ...SAFE_USER_SELECT,
        _count: {
          select: {
            workspaces: true,
            resources: true,
            sessions: true,
          },
        },
      },
      orderBy: { [params.sortBy]: params.sortOrder },
      skip: (params.page - 1) * params.limit,
      take: params.limit,
    }),
    prisma.user.count({ where }),
  ]);

  const now = new Date();
  const data = users.map(({ _count, storageQuotaBytes, storageUsedBytes, ...user }) => ({
    ...user,
    isActivelyBanned: isActivelyBannedAt(user.banned, user.banExpires, now),
    email: maskEmailForViewer(user.email, actorRole),
    storageQuotaBytes: storageQuotaBytes !== null ? storageQuotaBytes.toString() : null,
    storageUsedBytes: storageUsedBytes.toString(),
    counts: _count,
  }));

  return {
    data,
    meta: {
      page: params.page,
      limit: params.limit,
      total,
      hasNextPage: params.page * params.limit < total,
    },
  };
}

export async function getAdminUserDetail(userId: string, actorRole: AdminRole) {
  const now = new Date();
  const [user, workspaces, nodes, resourcesGrouped, annotations, scratchpads, storageAgg, activeSessions] =
    await Promise.all([
      prisma.user.findUnique({ where: { id: userId }, select: SAFE_USER_SELECT }),
      prisma.workspace.count({ where: { userId } }),
      prisma.node.count({ where: { userId } }),
      prisma.resource.groupBy({ by: ['type'], where: { userId }, _count: { _all: true } }),
      prisma.annotation.count({ where: { userId, deletedAt: null } }),
      prisma.scratchpad.count({ where: { userId } }),
      prisma.object.aggregate({ where: { userId }, _count: { _all: true }, _sum: { sizeBytes: true } }),
      prisma.session.count({ where: { userId, revokedAt: null, expiresAt: { gt: now } } }),
    ]);

  if (!user) {
    throw new AppError('User not found.', 404, 'NOT_FOUND');
  }

  const resourcesByType: Record<string, number> = {};
  let resourcesTotal = 0;
  for (const row of resourcesGrouped) {
    resourcesByType[row.type] = row._count._all;
    resourcesTotal += row._count._all;
  }

  return {
    ...user,
    isActivelyBanned: isActivelyBannedAt(user.banned, user.banExpires, now),
    email: maskEmailForViewer(user.email, actorRole),
    storageQuotaBytes: user.storageQuotaBytes !== null ? user.storageQuotaBytes.toString() : null,
    storageUsedBytes: user.storageUsedBytes.toString(),
    stats: {
      workspaces,
      nodes,
      resourcesTotal,
      resourcesByType,
      annotations,
      scratchpads,
      objectsCount: storageAgg._count._all,
      storageUsedBytes: (storageAgg._sum.sizeBytes ?? 0n).toString(),
      activeSessions,
    },
  };
}

export async function banAdminUser(
  targetUserId: string,
  input: { reason: string; expiresAt?: string | null },
  actor: ActorMeta,
) {
  assertNotSelfAction(actor.id, targetUserId, 'ban');

  const result = await prisma.$transaction(async (tx) => {
    const target = await tx.user.findUnique({ where: { id: targetUserId }, select: SAFE_USER_SELECT });
    if (!target) throw new AppError('User not found.', 404, 'NOT_FOUND');

    assertCanModerateTarget(actor.role, target.role);

    if (target.role === 'super_admin') {
      const activeSuperAdmins = await tx.$queryRaw<Array<{ id: string }>>`
        SELECT "id" FROM "users"
        WHERE "role" = 'super_admin'
          AND ("banned" = false OR ("banExpires" IS NOT NULL AND "banExpires" <= NOW()))
        FOR UPDATE
      `;
      assertNotLastSuperAdmin(
        target.role,
        activeSuperAdmins.length,
        'Cannot ban the last active super_admin.',
      );
    }

    const updated = await tx.user.update({
      where: { id: targetUserId },
      data: {
        banned: true,
        banReason: input.reason,
        banExpires: input.expiresAt ? new Date(input.expiresAt) : null,
      },
      select: SAFE_USER_SELECT,
    });

    const revoked = await tx.session.updateMany({
      where: { userId: targetUserId, revokedAt: null },
      data: { revokedAt: new Date() },
    });

    const audit = await writeAuditLog(
      {
        actorId: actor.id,
        actorRole: actor.role,
        action: input.expiresAt ? 'user.ban_temp' : 'user.ban',
        targetType: 'user',
        targetId: targetUserId,
        targetUserId,
        reason: input.reason,
        beforeState: { banned: target.banned, banReason: target.banReason, banExpires: target.banExpires },
        afterState: {
          banned: updated.banned,
          banReason: updated.banReason,
          banExpires: updated.banExpires,
          sessionsRevoked: revoked.count,
        },
        request: actor.request,
      },
      tx,
    );

    return {
      user: {
        ...updated,
        storageQuotaBytes: updated.storageQuotaBytes !== null ? updated.storageQuotaBytes.toString() : null,
      },
      sessionsRevoked: revoked.count,
      auditLogId: audit.id,
    };
  });
  await invalidateUserAccess(targetUserId);
  return result;
}

export async function unbanAdminUser(targetUserId: string, reason: string, actor: ActorMeta) {
  const result = await prisma.$transaction(async (tx) => {
    const target = await tx.user.findUnique({ where: { id: targetUserId }, select: SAFE_USER_SELECT });
    if (!target) throw new AppError('User not found.', 404, 'NOT_FOUND');

    assertCanModerateTarget(actor.role, target.role);

    const updated = await tx.user.update({
      where: { id: targetUserId },
      data: { banned: false, banReason: null, banExpires: null },
      select: SAFE_USER_SELECT,
    });

    const audit = await writeAuditLog(
      {
        actorId: actor.id,
        actorRole: actor.role,
        action: 'user.unban',
        targetType: 'user',
        targetId: targetUserId,
        targetUserId,
        reason,
        beforeState: { banned: target.banned, banReason: target.banReason, banExpires: target.banExpires },
        afterState: { banned: false, banReason: null, banExpires: null },
        request: actor.request,
      },
      tx,
    );

    return {
      user: {
        ...updated,
        storageQuotaBytes: updated.storageQuotaBytes !== null ? updated.storageQuotaBytes.toString() : null,
      },
      auditLogId: audit.id,
    };
  });
  await invalidateUserAccess(targetUserId);
  return result;
}

export async function updateAdminUserRestrictions(
  targetUserId: string,
  input: { restrictions: UserRestriction[]; reason: string },
  actor: ActorMeta,
) {
  assertNotSelfAction(actor.id, targetUserId, 'restrict');

  const result = await prisma.$transaction(async (tx) => {
    const target = await tx.user.findUnique({ where: { id: targetUserId }, select: SAFE_USER_SELECT });
    if (!target) throw new AppError('User not found.', 404, 'NOT_FOUND');

    assertCanModerateTarget(actor.role, target.role);

    const uniqueRestrictions = Array.from(new Set(input.restrictions));
    const updated = await tx.user.update({
      where: { id: targetUserId },
      data: {
        restrictions: uniqueRestrictions,
        restrictionReason: uniqueRestrictions.length > 0 ? input.reason : null,
        restrictedAt: uniqueRestrictions.length > 0 ? new Date() : null,
      },
      select: SAFE_USER_SELECT,
    });

    const audit = await writeAuditLog(
      {
        actorId: actor.id,
        actorRole: actor.role,
        action: 'user.restrictions.update',
        targetType: 'user',
        targetId: targetUserId,
        targetUserId,
        reason: input.reason,
        beforeState: { restrictions: target.restrictions, restrictionReason: target.restrictionReason },
        afterState: { restrictions: updated.restrictions, restrictionReason: updated.restrictionReason },
        request: actor.request,
      },
      tx,
    );

    return {
      user: {
        ...updated,
        storageQuotaBytes: updated.storageQuotaBytes !== null ? updated.storageQuotaBytes.toString() : null,
      },
      auditLogId: audit.id,
    };
  });
  await invalidateUserAccess(targetUserId);
  return result;
}

export async function updateAdminUserQuotas(
  targetUserId: string,
  input: { storageQuotaBytes?: number | null; workspaceLimit?: number | null; reason: string },
  actor: ActorMeta,
) {
  const result = await prisma.$transaction(async (tx) => {
    const target = await tx.user.findUnique({ where: { id: targetUserId }, select: SAFE_USER_SELECT });
    if (!target) throw new AppError('User not found.', 404, 'NOT_FOUND');

    assertCanManageUserQuotas(actor.id, actor.role, targetUserId, target.role);

    const updated = await tx.user.update({
      where: { id: targetUserId },
      data: {
        ...(input.storageQuotaBytes !== undefined
          ? { storageQuotaBytes: input.storageQuotaBytes === null ? null : BigInt(input.storageQuotaBytes) }
          : {}),
        ...(input.workspaceLimit !== undefined ? { workspaceLimit: input.workspaceLimit } : {}),
      },
      select: SAFE_USER_SELECT,
    });

    const audit = await writeAuditLog(
      {
        actorId: actor.id,
        actorRole: actor.role,
        action: 'user.quotas.update',
        targetType: 'user',
        targetId: targetUserId,
        targetUserId,
        reason: input.reason,
        beforeState: {
          storageQuotaBytes: target.storageQuotaBytes?.toString() ?? null,
          workspaceLimit: target.workspaceLimit,
        },
        afterState: {
          storageQuotaBytes: updated.storageQuotaBytes?.toString() ?? null,
          workspaceLimit: updated.workspaceLimit,
        },
        request: actor.request,
      },
      tx,
    );

    return {
      user: {
        ...updated,
        storageQuotaBytes: updated.storageQuotaBytes !== null ? updated.storageQuotaBytes.toString() : null,
      },
      auditLogId: audit.id,
    };
  });
  await invalidateUserAccess(targetUserId);
  return result;
}

export async function updateAdminUserRole(
  targetUserId: string,
  input: { role: AdminRole; reason: string },
  actor: ActorMeta,
) {
  assertNotSelfAction(actor.id, targetUserId, 'change the role of');

  const result = await prisma.$transaction(async (tx) => {
    const target = await tx.user.findUnique({ where: { id: targetUserId }, select: SAFE_USER_SELECT });
    if (!target) throw new AppError('User not found.', 404, 'NOT_FOUND');

    assertCanAssignRole(actor.role, target.role, input.role);

    if (target.role === 'super_admin' && input.role !== 'super_admin') {
      // Lock active super_admin rows inside transaction to prevent concurrent demotion to 0
      const activeSuperAdmins = await tx.$queryRaw<Array<{ id: string }>>`
        SELECT "id" FROM "users"
        WHERE "role" = 'super_admin'
          AND ("banned" = false OR ("banExpires" IS NOT NULL AND "banExpires" <= NOW()))
        FOR UPDATE
      `;
      assertNotLastSuperAdmin(
        target.role,
        activeSuperAdmins.length,
        'Cannot demote the last active super_admin.',
      );
    }

    const updated = await tx.user.update({
      where: { id: targetUserId },
      data: { role: input.role },
      select: SAFE_USER_SELECT,
    });

    const audit = await writeAuditLog(
      {
        actorId: actor.id,
        actorRole: actor.role,
        action: 'user.role.update',
        targetType: 'user',
        targetId: targetUserId,
        targetUserId,
        reason: input.reason,
        beforeState: { role: target.role },
        afterState: { role: updated.role },
        request: actor.request,
      },
      tx,
    );

    return {
      user: {
        ...updated,
        storageQuotaBytes: updated.storageQuotaBytes !== null ? updated.storageQuotaBytes.toString() : null,
      },
      auditLogId: audit.id,
    };
  });
  await invalidateUserAccess(targetUserId);
  return result;
}
