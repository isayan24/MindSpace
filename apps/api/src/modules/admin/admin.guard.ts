import type { FastifyReply, FastifyRequest, preHandlerHookHandler } from 'fastify';
import {
  ADMIN_ERROR_CODES,
  hasPermission,
  isOperatorRole,
  type AdminPermission,
  type AdminRole,
} from '@mindspace/shared';
import { prisma } from '@mindspace/db';
import { adminAuth } from '../../lib/admin-auth.js';
import { env } from '../../config/env.js';
import { parseOriginList } from '../../plugins/cors.js';
import { isAllowedAdminOrigin } from './admin-auth.routes.js';

const STATE_CHANGING_METHODS = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);

export interface AdminUserContext {
  id: string;
  email: string;
  username: string | null;
  name: string;
  role: AdminRole;
  banned: boolean;
  banExpires: Date | null;
  twoFactorEnabled: boolean;
}

export interface AdminSessionContext {
  id: string;
  userId: string;
  createdAt: Date;
  expiresAt: Date;
  revokedAt: Date | null;
  lastVerifiedAt: Date | null;
}

declare module 'fastify' {
  interface FastifyRequest {
    adminUser?: AdminUserContext;
    adminSession?: AdminSessionContext;
  }
}

export function isBanActive(banned: boolean | null | undefined, banExpires: Date | null | undefined, now = new Date()): boolean {
  if (!banned) return false;
  if (!banExpires) return true;
  return banExpires.getTime() > now.getTime();
}

export function isOperatorSessionFresh(
  session: Pick<AdminSessionContext, 'createdAt' | 'lastVerifiedAt'>,
  windowSeconds: number,
  now = new Date(),
): boolean {
  const reference = session.lastVerifiedAt ?? session.createdAt;
  if (!reference) return false;
  return now.getTime() - reference.getTime() <= windowSeconds * 1000;
}

export function isOperatorSessionWithinMaxAge(
  session: Pick<AdminSessionContext, 'createdAt'>,
  maxAgeSeconds: number,
  now = new Date(),
): boolean {
  return now.getTime() - session.createdAt.getTime() <= maxAgeSeconds * 1000;
}

function buildHeadersFromRequest(request: FastifyRequest): Headers {
  const headers = new Headers();
  for (const [key, value] of Object.entries(request.headers)) {
    if (!value) continue;
    if (Array.isArray(value)) {
      for (const v of value) headers.append(key, v);
    } else {
      headers.set(key, value);
    }
  }
  return headers;
}

export interface AdminDbClient {
  loadSessionWithUser(sessionId: string): Promise<{
    user: AdminUserContext;
    session: AdminSessionContext;
  } | null>;
}

/**
 * Default DB loader reading live role/ban/MFA/revocation state directly from PostgreSQL.
 * Runs after Better Auth session verification so revoked or banned sessions are blocked immediately.
 */
const defaultAdminDbClient: AdminDbClient = {
  async loadSessionWithUser(sessionId: string) {
    // Typed projection compatible before and after `prisma generate`
    const db = prisma as unknown as {
      session: {
        findUnique(args: {
          where: { id: string };
          select: Record<string, unknown>;
        }): Promise<{
          id: string;
          userId: string;
          createdAt: Date;
          expiresAt: Date;
          revokedAt?: Date | null;
          lastVerifiedAt?: Date | null;
          user: {
            id: string;
            email: string;
            username?: string | null;
            name: string;
            role?: AdminRole;
            banned?: boolean;
            banExpires?: Date | null;
            twoFactorEnabled?: boolean;
          };
        } | null>;
      };
    };

    const row = await db.session.findUnique({
      where: { id: sessionId },
      select: {
        id: true,
        userId: true,
        createdAt: true,
        expiresAt: true,
        revokedAt: true,
        lastVerifiedAt: true,
        user: {
          select: {
            id: true,
            email: true,
            username: true,
            name: true,
            role: true,
            banned: true,
            banExpires: true,
            twoFactorEnabled: true,
          },
        },
      },
    });

    if (!row?.user) return null;

    return {
      session: {
        id: row.id,
        userId: row.userId,
        createdAt: new Date(row.createdAt),
        expiresAt: new Date(row.expiresAt),
        revokedAt: row.revokedAt ? new Date(row.revokedAt) : null,
        lastVerifiedAt: row.lastVerifiedAt ? new Date(row.lastVerifiedAt) : null,
      },
      user: {
        id: row.user.id,
        email: row.user.email,
        username: row.user.username ?? null,
        name: row.user.name,
        role: row.user.role ?? 'user',
        banned: Boolean(row.user.banned),
        banExpires: row.user.banExpires ? new Date(row.user.banExpires) : null,
        twoFactorEnabled: Boolean(row.user.twoFactorEnabled),
      },
    };
  },
};

export interface AdminGuardDeps {
  getSession?: (headers: Headers) => Promise<{ user: { id: string }; session: { id: string } } | null>;
  dbClient?: AdminDbClient;
  allowedOrigins?: string[];
  mfaRequired?: boolean;
  stepUpWindowSeconds?: number;
  sessionMaxAgeSeconds?: number;
  now?: () => Date;
}

export interface AdminGuardOptions {
  requireStepUp?: boolean;
  allowMissingMfa?: boolean;
}

/**
 * Factory creating a fail-closed admin preHandler chain.
 * Dependency-injectable so security/RBAC unit tests run cleanly without a live DB.
 */
export function createAdminGuard(deps: AdminGuardDeps = {}) {
  const getSession = deps.getSession ?? ((headers) => adminAuth.api.getSession({ headers }));
  const dbClient = deps.dbClient ?? defaultAdminDbClient;
  const allowedOrigins = deps.allowedOrigins ?? parseOriginList(env.ADMIN_ORIGIN);
  const mfaRequired = deps.mfaRequired ?? env.ADMIN_MFA_REQUIRED;
  const stepUpWindowSeconds = deps.stepUpWindowSeconds ?? env.ADMIN_STEP_UP_WINDOW_SECONDS;
  const sessionMaxAgeSeconds = deps.sessionMaxAgeSeconds ?? env.ADMIN_SESSION_MAX_AGE_SECONDS;
  const getNow = deps.now ?? (() => new Date());

  const requireAdminOrigin: preHandlerHookHandler = async (request: FastifyRequest, reply: FastifyReply) => {
    if (STATE_CHANGING_METHODS.has(request.method) && !isAllowedAdminOrigin(request, allowedOrigins)) {
      return reply.status(403).send({
        error: {
          code: ADMIN_ERROR_CODES.INVALID_ORIGIN,
          message: 'Request origin is not permitted for admin actions.',
        },
      });
    }
  };

  const authenticateAdmin: preHandlerHookHandler = async (request: FastifyRequest, reply: FastifyReply) => {
    const authSession = await getSession(buildHeadersFromRequest(request));
    if (!authSession?.session?.id) {
      return reply.status(401).send({
        error: {
          code: 'UNAUTHORIZED',
          message: 'Admin authentication required.',
        },
      });
    }

    const liveRecord = await dbClient.loadSessionWithUser(authSession.session.id);
    if (!liveRecord) {
      return reply.status(401).send({
        error: {
          code: ADMIN_ERROR_CODES.SESSION_REVOKED,
          message: 'Admin session is no longer valid.',
        },
      });
    }

    const now = getNow();
    if (liveRecord.session.revokedAt || liveRecord.session.expiresAt.getTime() <= now.getTime()) {
      return reply.status(401).send({
        error: {
          code: ADMIN_ERROR_CODES.SESSION_REVOKED,
          message: 'Admin session has been revoked or expired.',
        },
      });
    }

    if (!isOperatorSessionWithinMaxAge(liveRecord.session, sessionMaxAgeSeconds, now)) {
      return reply.status(401).send({
        error: {
          code: ADMIN_ERROR_CODES.SESSION_REVOKED,
          message: 'Admin session exceeded maximum allowed age. Please sign in again.',
        },
      });
    }

    if (isBanActive(liveRecord.user.banned, liveRecord.user.banExpires, now)) {
      return reply.status(403).send({
        error: {
          code: ADMIN_ERROR_CODES.ACCOUNT_BANNED,
          message: 'This account has been suspended.',
        },
      });
    }

    if (!isOperatorRole(liveRecord.user.role)) {
      return reply.status(403).send({
        error: {
          code: ADMIN_ERROR_CODES.ADMIN_FORBIDDEN,
          message: 'Admin access is restricted to authorized operators.',
        },
      });
    }

    request.adminUser = liveRecord.user;
    request.adminSession = liveRecord.session;
  };

  function requireMfaVerified(): preHandlerHookHandler {
    return async (request: FastifyRequest, reply: FastifyReply) => {
      if (!mfaRequired) return;
      if (!request.adminUser?.twoFactorEnabled) {
        return reply.status(403).send({
          error: {
            code: ADMIN_ERROR_CODES.MFA_REQUIRED,
            message: 'Two-factor authentication must be enabled to access the admin panel.',
          },
        });
      }
    };
  }

  function requirePermission(permission: AdminPermission): preHandlerHookHandler {
    return async (request: FastifyRequest, reply: FastifyReply) => {
      const role = request.adminUser?.role;
      if (!role || !hasPermission(role, permission)) {
        return reply.status(403).send({
          error: {
            code: ADMIN_ERROR_CODES.ADMIN_FORBIDDEN,
            message: 'You do not have permission to perform this action.',
          },
        });
      }
    };
  }

  const requireStepUp: preHandlerHookHandler = async (request: FastifyRequest, reply: FastifyReply) => {
    const session = request.adminSession;
    if (!session || !isOperatorSessionFresh(session, stepUpWindowSeconds, getNow())) {
      return reply.status(403).send({
        error: {
          code: ADMIN_ERROR_CODES.STEP_UP_REQUIRED,
          message: 'Please re-verify your identity to perform this high-risk action.',
        },
      });
    }
  };

  function requireAdminAccess(
    permission?: AdminPermission,
    options: AdminGuardOptions = {},
  ): preHandlerHookHandler[] {
    const chain: preHandlerHookHandler[] = [requireAdminOrigin, authenticateAdmin];
    if (!options.allowMissingMfa) {
      chain.push(requireMfaVerified());
    }
    if (permission) {
      chain.push(requirePermission(permission));
    }
    if (options.requireStepUp) {
      chain.push(requireStepUp);
    }
    return chain;
  }

  return {
    requireAdminOrigin,
    authenticateAdmin,
    requireMfaVerified,
    requirePermission,
    requireStepUp,
    requireAdminAccess,
  };
}

export const defaultAdminGuard = createAdminGuard();
export const {
  requireAdminOrigin,
  authenticateAdmin,
  requireMfaVerified,
  requirePermission,
  requireStepUp,
  requireAdminAccess,
} = defaultAdminGuard;
