import { describe, expect, it, vi } from 'vitest';
import type { FastifyReply, FastifyRequest, preHandlerHookHandler } from 'fastify';
import { ADMIN_ERROR_CODES, type AdminPermission, type AdminRole } from '@mindspace/shared';
import { envSchema } from '../../config/env.js';
import { isAdminPath } from '../../plugins/cors.js';
import { LOGGER_REDACT_PATHS } from '../../app.js';
import {
  createAdminGuard,
  isBanActive,
  isOperatorSessionFresh,
  type AdminSessionContext,
  type AdminUserContext,
} from './admin.guard.js';
import { sanitizeAuditState, writeAuditLog } from './admin.audit.js';

function createMockReply() {
  const reply = {
    statusCode: 200,
    payload: undefined as unknown,
    status(code: number) {
      this.statusCode = code;
      return this;
    },
    send(body: unknown) {
      this.payload = body;
      return this;
    },
  };
  return reply as unknown as FastifyReply & { statusCode: number; payload: { error?: { code: string } } };
}

function createMockRequest(overrides: Partial<FastifyRequest> = {}): FastifyRequest {
  return {
    method: 'GET',
    headers: {
      origin: 'https://admin.syan.space',
      'user-agent': 'vitest-agent',
    },
    ip: '127.0.0.1',
    id: 'req-123',
    ...overrides,
  } as unknown as FastifyRequest;
}

function makeOperator(overrides: Partial<AdminUserContext> = {}): AdminUserContext {
  return {
    id: 'user-1',
    email: 'op@mindspace.app',
    username: 'operator',
    name: 'Operator',
    role: 'admin',
    banned: false,
    banExpires: null,
    twoFactorEnabled: true,
    ...overrides,
  };
}

function makeSession(now: Date, overrides: Partial<AdminSessionContext> = {}): AdminSessionContext {
  return {
    id: 'sess-1',
    userId: 'user-1',
    createdAt: new Date(now.getTime() - 60_000),
    expiresAt: new Date(now.getTime() + 3_600_000),
    revokedAt: null,
    lastVerifiedAt: new Date(now.getTime() - 60_000),
    ...overrides,
  };
}

async function runChain(
  chain: preHandlerHookHandler[],
  req: FastifyRequest,
) {
  const reply = createMockReply();
  for (const handler of chain) {
    await handler.call({} as never, req, reply, () => {});
    if (reply.payload !== undefined) return { blocked: true, reply };
  }
  return { blocked: false, reply };
}

describe('adminAuth & guard security guarantees', () => {
  const fixedNow = new Date('2026-12-24T12:00:00.000Z');
  const allowedOrigins = ['https://admin.syan.space'];

  it('AC-002: rejects unauthenticated callers with 401 UNAUTHORIZED', async () => {
    const guard = createAdminGuard({
      allowedOrigins,
      getSession: async () => null,
      now: () => fixedNow,
    });
    const res = await runChain(guard.requireAdminAccess('admin:audit:read'), createMockRequest());
    expect(res.blocked).toBe(true);
    expect(res.reply.statusCode).toBe(401);
    expect(res.reply.payload.error?.code).toBe('UNAUTHORIZED');
  });

  it('AC-002: rejects regular user role with 403 ADMIN_FORBIDDEN', async () => {
    const guard = createAdminGuard({
      allowedOrigins,
      mfaRequired: true,
      getSession: async () => ({ user: { id: 'u' }, session: { id: 's' } }),
      dbClient: {
        loadSessionWithUser: async () => ({
          user: makeOperator({ role: 'user', twoFactorEnabled: true }),
          session: makeSession(fixedNow),
        }),
      },
      now: () => fixedNow,
    });
    const res = await runChain(guard.requireAdminAccess('admin:overview:read'), createMockRequest());
    expect(res.blocked).toBe(true);
    expect(res.reply.statusCode).toBe(403);
    expect(res.reply.payload.error?.code).toBe(ADMIN_ERROR_CODES.ADMIN_FORBIDDEN);
  });

  it('AC-003: rejects banned operator immediately and ignores expired ban', async () => {
    expect(isBanActive(true, null, fixedNow)).toBe(true);
    expect(isBanActive(true, new Date(fixedNow.getTime() + 60_000), fixedNow)).toBe(true);
    expect(isBanActive(true, new Date(fixedNow.getTime() - 60_000), fixedNow)).toBe(false);

    const guard = createAdminGuard({
      allowedOrigins,
      getSession: async () => ({ user: { id: 'u' }, session: { id: 's' } }),
      dbClient: {
        loadSessionWithUser: async () => ({
          user: makeOperator({ banned: true, banExpires: null }),
          session: makeSession(fixedNow),
        }),
      },
      now: () => fixedNow,
    });
    const res = await runChain(guard.requireAdminAccess('admin:overview:read'), createMockRequest());
    expect(res.blocked).toBe(true);
    expect(res.reply.statusCode).toBe(403);
    expect(res.reply.payload.error?.code).toBe(ADMIN_ERROR_CODES.ACCOUNT_BANNED);
  });

  it('AC-003 & AC-005: rejects revoked or over-aged operator session with 401 SESSION_REVOKED', async () => {
    const revokedGuard = createAdminGuard({
      allowedOrigins,
      getSession: async () => ({ user: { id: 'u' }, session: { id: 's' } }),
      dbClient: {
        loadSessionWithUser: async () => ({
          user: makeOperator(),
          session: makeSession(fixedNow, { revokedAt: new Date(fixedNow.getTime() - 1000) }),
        }),
      },
      now: () => fixedNow,
    });
    const revoked = await runChain(revokedGuard.requireAdminAccess('admin:overview:read'), createMockRequest());
    expect(revoked.blocked).toBe(true);
    expect(revoked.reply.statusCode).toBe(401);
    expect(revoked.reply.payload.error?.code).toBe(ADMIN_ERROR_CODES.SESSION_REVOKED);

    const agedGuard = createAdminGuard({
      allowedOrigins,
      sessionMaxAgeSeconds: 3600,
      getSession: async () => ({ user: { id: 'u' }, session: { id: 's' } }),
      dbClient: {
        loadSessionWithUser: async () => ({
          user: makeOperator(),
          session: makeSession(fixedNow, { createdAt: new Date(fixedNow.getTime() - 7_200_000) }),
        }),
      },
      now: () => fixedNow,
    });
    const aged = await runChain(agedGuard.requireAdminAccess('admin:overview:read'), createMockRequest());
    expect(aged.blocked).toBe(true);
    expect(aged.reply.statusCode).toBe(401);
    expect(aged.reply.payload.error?.code).toBe(ADMIN_ERROR_CODES.SESSION_REVOKED);
  });

  it('AC-004: enforces MFA only when mfaRequired is true', async () => {
    const prodGuard = createAdminGuard({
      allowedOrigins,
      mfaRequired: true,
      getSession: async () => ({ user: { id: 'u' }, session: { id: 's' } }),
      dbClient: {
        loadSessionWithUser: async () => ({
          user: makeOperator({ twoFactorEnabled: false }),
          session: makeSession(fixedNow),
        }),
      },
      now: () => fixedNow,
    });
    const blocked = await runChain(prodGuard.requireAdminAccess('admin:overview:read'), createMockRequest());
    expect(blocked.blocked).toBe(true);
    expect(blocked.reply.statusCode).toBe(403);
    expect(blocked.reply.payload.error?.code).toBe(ADMIN_ERROR_CODES.MFA_REQUIRED);

    const allowedEnrollment = await runChain(
      prodGuard.requireAdminAccess(undefined, { allowMissingMfa: true }),
      createMockRequest(),
    );
    expect(allowedEnrollment.blocked).toBe(false);

    const devGuard = createAdminGuard({
      allowedOrigins,
      mfaRequired: false,
      getSession: async () => ({ user: { id: 'u' }, session: { id: 's' } }),
      dbClient: {
        loadSessionWithUser: async () => ({
          user: makeOperator({ twoFactorEnabled: false }),
          session: makeSession(fixedNow),
        }),
      },
      now: () => fixedNow,
    });
    const devAllowed = await runChain(devGuard.requireAdminAccess('admin:overview:read'), createMockRequest());
    expect(devAllowed.blocked).toBe(false);
  });

  it('AC-005: enforces RBAC matrix across viewer, support, admin, and super_admin', async () => {
    const cases: Array<{ role: AdminRole; permission: AdminPermission; allowed: boolean }> = [
      { role: 'viewer', permission: 'admin:overview:read', allowed: true },
      { role: 'viewer', permission: 'admin:audit:read', allowed: false },
      { role: 'viewer', permission: 'admin:users:ban', allowed: false },
      { role: 'support', permission: 'admin:audit:read', allowed: true },
      { role: 'support', permission: 'admin:sessions:revoke', allowed: true },
      { role: 'support', permission: 'admin:users:ban', allowed: false },
      { role: 'admin', permission: 'admin:users:ban', allowed: true },
      { role: 'admin', permission: 'admin:users:role', allowed: false },
      { role: 'super_admin', permission: 'admin:users:role', allowed: true },
    ];

    for (const { role, permission, allowed } of cases) {
      const guard = createAdminGuard({
        allowedOrigins,
        mfaRequired: true,
        getSession: async () => ({ user: { id: 'u' }, session: { id: 's' } }),
        dbClient: {
          loadSessionWithUser: async () => ({
            user: makeOperator({ role }),
            session: makeSession(fixedNow),
          }),
        },
        now: () => fixedNow,
      });
      const res = await runChain(guard.requireAdminAccess(permission), createMockRequest());
      expect(res.blocked, `${role} -> ${permission}`).toBe(!allowed);
      if (!allowed) {
        expect(res.reply.statusCode).toBe(403);
        expect(res.reply.payload.error?.code).toBe(ADMIN_ERROR_CODES.ADMIN_FORBIDDEN);
      }
    }
  });

  it('AC-006: requires fresh step-up verification for high-risk actions', async () => {
    const staleSession = makeSession(fixedNow, {
      lastVerifiedAt: new Date(fixedNow.getTime() - 15 * 60_000),
    });
    expect(isOperatorSessionFresh(staleSession, 600, fixedNow)).toBe(false);

    const guard = createAdminGuard({
      allowedOrigins,
      stepUpWindowSeconds: 600,
      getSession: async () => ({ user: { id: 'u' }, session: { id: 's' } }),
      dbClient: {
        loadSessionWithUser: async () => ({ user: makeOperator(), session: staleSession }),
      },
      now: () => fixedNow,
    });
    const res = await runChain(
      guard.requireAdminAccess('admin:users:ban', { requireStepUp: true }),
      createMockRequest({ method: 'POST' }),
    );
    expect(res.blocked).toBe(true);
    expect(res.reply.statusCode).toBe(403);
    expect(res.reply.payload.error?.code).toBe(ADMIN_ERROR_CODES.STEP_UP_REQUIRED);
  });

  it('AC-007: rejects state-changing requests from missing or unlisted Origin', async () => {
    expect(isAdminPath('/api/admin-auth/sign-in/email')).toBe(true);
    expect(isAdminPath('/api/v1/admin/audit')).toBe(true);
    expect(isAdminPath('/api/v1/workspaces')).toBe(false);

    const guard = createAdminGuard({
      allowedOrigins,
      getSession: async () => ({ user: { id: 'u' }, session: { id: 's' } }),
      dbClient: {
        loadSessionWithUser: async () => ({ user: makeOperator(), session: makeSession(fixedNow) }),
      },
      now: () => fixedNow,
    });

    const badOrigin = await runChain(
      guard.requireAdminAccess('admin:users:ban'),
      createMockRequest({ method: 'POST', headers: { origin: 'https://mind.syan.space' } }),
    );
    expect(badOrigin.blocked).toBe(true);
    expect(badOrigin.reply.statusCode).toBe(403);
    expect(badOrigin.reply.payload.error?.code).toBe(ADMIN_ERROR_CODES.INVALID_ORIGIN);

    const missingOrigin = await runChain(
      guard.requireAdminAccess('admin:users:ban'),
      createMockRequest({ method: 'POST', headers: {} }),
    );
    expect(missingOrigin.blocked).toBe(true);
    expect(missingOrigin.reply.statusCode).toBe(403);
  });

  it('AC-008: fails env validation with weak/default secrets in prod and redacts log fields', () => {
    const prodBad = envSchema.safeParse({
      NODE_ENV: 'production',
      SESSION_SECRET: 'development-session-secret-at-least-16-chars',
    });
    expect(prodBad.success).toBe(false);

    const prodGood = envSchema.safeParse({
      NODE_ENV: 'production',
      SESSION_SECRET: 'a-very-strong-production-session-secret-123456',
      ADMIN_BETTER_AUTH_SECRET: 'a-distinct-strong-admin-auth-secret-789012',
    });
    expect(prodGood.success).toBe(true);
    if (prodGood.success) {
      expect(prodGood.data.ADMIN_MFA_REQUIRED).toBe(true);
    }

    const devGood = envSchema.safeParse({ NODE_ENV: 'development' });
    expect(devGood.success).toBe(true);
    if (devGood.success) {
      expect(devGood.data.ADMIN_MFA_REQUIRED).toBe(false);
    }

    expect(LOGGER_REDACT_PATHS).toContain('req.headers.cookie');
    expect(LOGGER_REDACT_PATHS).toContain('*.password');
    expect(LOGGER_REDACT_PATHS).toContain('*.totpSecret');
  });

  it('AC-009: strips secrets from audit snapshots and writes append-only payload', async () => {
    const cleaned = sanitizeAuditState({
      role: 'admin',
      password: 'plaintext-password',
      nested: {
        totpSecret: 'ABCDEF',
        backupCodes: ['123456'],
        sizeBytes: 42n,
      },
    });
    expect(cleaned).toEqual({
      role: 'admin',
      password: '[Redacted]',
      nested: {
        totpSecret: '[Redacted]',
        backupCodes: '[Redacted]',
        sizeBytes: '42',
      },
    });

    const create = vi.fn().mockResolvedValue({ id: 'audit-1' });
    const res = await writeAuditLog(
      {
        actorId: 'actor-1',
        actorRole: 'super_admin',
        action: 'user.ban',
        targetType: 'user',
        targetId: 'user-2',
        targetUserId: 'user-2',
        reason: 'Abusive scraping activity detected',
        beforeState: { banned: false, token: 'secret-tok' },
        afterState: { banned: true },
        request: createMockRequest(),
      },
      { adminAuditLog: { create } },
    );

    expect(res.id).toBe('audit-1');
    expect(create).toHaveBeenCalledOnce();
    const callData = create.mock.calls[0]?.[0]?.data;
    expect(callData.beforeState).toEqual({ banned: false, token: '[Redacted]' });
    expect(callData.actorRole).toBe('super_admin');
  });
});
