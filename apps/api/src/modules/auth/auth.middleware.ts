import type { FastifyRequest, FastifyReply } from 'fastify';
import { ADMIN_ERROR_CODES, type UserRestriction } from '@mindspace/shared';
import { prisma } from '@mindspace/db';
import { auth } from '../../lib/auth.js';
import {
  getRestrictionMessage,
  isBlockedByReadOnly,
  type UserAccessContext,
} from './access-enforcement.js';
import {
  getCachedSessionAccess,
  getUserAccessVersion,
  setCachedSessionAccess,
} from './session-access.cache.js';

declare module 'fastify' {
  interface FastifyRequest {
    userAccess?: UserAccessContext;
  }
}

export function isUserBanActive(
  banned: boolean | null | undefined,
  banExpires: Date | null | undefined,
  now = new Date(),
): boolean {
  if (!banned) return false;
  if (!banExpires) return true;
  return banExpires.getTime() > now.getTime();
}

export async function authenticate(request: FastifyRequest, reply: FastifyReply) {
  const headers = new Headers();
  for (const [key, value] of Object.entries(request.headers)) {
    if (value) {
      if (Array.isArray(value)) {
        for (const v of value) headers.append(key, v);
      } else {
        headers.set(key, value);
      }
    }
  }

  const session = await auth.api.getSession({ headers });

  if (!session) {
    return reply.status(401).send({
      error: {
        code: 'UNAUTHORIZED',
        message: 'Authentication required',
      },
    });
  }

  // Try Redis cache first (30s TTL, O(1) user-version invalidation).
  // Always falls back to PostgreSQL on miss or Redis error — never fails open to allow.
  const cached = await getCachedSessionAccess(session.session.id, session.user.id);
  let revokedAt: Date | null = null;
  let banned = false;
  let banExpires: Date | null = null;
  let restrictions: UserRestriction[] = [];
  let storageQuotaBytes: bigint | null = null;
  let workspaceLimit: number | null = null;

  if (cached) {
    revokedAt = cached.revokedAt;
    banned = cached.banned;
    banExpires = cached.banExpires;
    restrictions = cached.restrictions;
    storageQuotaBytes = cached.storageQuotaBytes;
    workspaceLimit = cached.workspaceLimit;
  } else {
    // Capture user access version BEFORE querying PostgreSQL to avoid stale-fill races
    const preQueryVersion = await getUserAccessVersion(session.user.id);
    const liveRecord = await prisma.session.findUnique({
      where: { id: session.session.id },
      select: {
        revokedAt: true,
        user: {
          select: {
            banned: true,
            banExpires: true,
            restrictions: true,
            storageQuotaBytes: true,
            workspaceLimit: true,
          },
        },
      },
    });

    if (!liveRecord) {
      return reply.status(401).send({
        error: {
          code: ADMIN_ERROR_CODES.SESSION_REVOKED,
          message: 'Session has been revoked. Please sign in again.',
        },
      });
    }

    revokedAt = liveRecord.revokedAt ?? null;
    banned = Boolean(liveRecord.user?.banned);
    banExpires = liveRecord.user?.banExpires ?? null;
    restrictions = Array.isArray(liveRecord.user?.restrictions)
      ? liveRecord.user.restrictions
      : [];
    storageQuotaBytes = liveRecord.user?.storageQuotaBytes ?? null;
    workspaceLimit = liveRecord.user?.workspaceLimit ?? null;

    await setCachedSessionAccess(
      session.session.id,
      {
        userId: session.user.id,
        revokedAt,
        banned,
        banExpires,
        restrictions,
        storageQuotaBytes,
        workspaceLimit,
      },
      undefined,
      undefined,
      preQueryVersion,
    );
  }

  if (revokedAt) {
    return reply.status(401).send({
      error: {
        code: ADMIN_ERROR_CODES.SESSION_REVOKED,
        message: 'Session has been revoked. Please sign in again.',
      },
    });
  }

  if (isUserBanActive(banned, banExpires)) {
    return reply.status(403).send({
      error: {
        code: ADMIN_ERROR_CODES.ACCOUNT_BANNED,
        message: 'Your account has been suspended.',
      },
    });
  }

  if (isBlockedByReadOnly(restrictions, request.method)) {
    return reply.status(403).send({
      error: {
        code: ADMIN_ERROR_CODES.USER_RESTRICTED,
        message: getRestrictionMessage('READ_ONLY'),
        details: { restriction: 'READ_ONLY' },
      },
    });
  }

  request.user = session.user;
  request.session = session.session;
  request.userAccess = {
    restrictions,
    storageQuotaBytes,
    workspaceLimit,
  };
}
