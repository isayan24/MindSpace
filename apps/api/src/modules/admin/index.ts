import type { FastifyInstance } from 'fastify';
import { verifyPassword } from 'better-auth/crypto';
import { z } from 'zod';
import { prisma } from '@mindspace/db';
import { ROLE_PERMISSIONS } from '@mindspace/shared';
import { AppError } from '../../core/errors/index.js';
import { createBoundedRateLimiter } from '../../core/rate-limit/rate-limiter.js';
import { env } from '../../config/env.js';
import { requireAdminAccess } from './admin.guard.js';
import { writeAuditLog } from './admin.audit.js';
import { adminAuditRoutes } from './audit/index.js';
import { adminOverviewRoutes } from './overview/index.js';
import { adminUsersRoutes } from './users/index.js';
import { adminSessionsRoutes } from './sessions/index.js';

export { adminAuthRoutes } from './admin-auth.routes.js';
export { createAdminGuard, requireAdminAccess } from './admin.guard.js';
export { writeAuditLog, sanitizeAuditState } from './admin.audit.js';

/**
 * MindSpace Admin API Module (`/api/v1/admin/*`).
 * See docs/admin-panel/03_API_MODULE_CONTRACT.md.
 */
export async function adminRoutes(app: FastifyInstance): Promise<void> {
  // Operator identity & permissions check (allows missing MFA so the UI can route to /mfa-setup)
  app.get(
    '/me',
    { preHandler: requireAdminAccess(undefined, { allowMissingMfa: true }) },
    async (request, reply) => {
      const user = request.adminUser!;
      const session = request.adminSession!;
      const reference = session.lastVerifiedAt ?? session.createdAt;
      const stepUpValidUntil = new Date(
        reference.getTime() + env.ADMIN_STEP_UP_WINDOW_SECONDS * 1000,
      ).toISOString();

      return reply.send({
        data: {
          user: {
            id: user.id,
            email: user.email,
            username: user.username,
            name: user.name,
            role: user.role,
            twoFactorEnabled: user.twoFactorEnabled,
          },
          permissions: ROLE_PERMISSIONS[user.role],
          mfaRequired: env.ADMIN_MFA_REQUIRED,
          session: {
            id: session.id,
            expiresAt: session.expiresAt.toISOString(),
            stepUpValidUntil,
          },
        },
      });
    },
  );

  // Per-operator atomic rate limiter for step-up password verification (Redis EVALSHA + bounded fallback)
  const STEP_UP_MAX_ATTEMPTS = 5;
  const STEP_UP_WINDOW_SECONDS = 15 * 60;
  const stepUpLimiter = createBoundedRateLimiter({
    keyPrefix: 'ms:admin-stepup',
    maxMemoryEntries: 10_000,
  });

  // Fresh password re-verification to satisfy `requireStepUp` high-risk mutations
  const stepUpBodySchema = z.object({
    password: z.string().min(1, 'Password is required').max(128),
  });

  app.post(
    '/step-up',
    { preHandler: requireAdminAccess() },
    async (request, reply) => {
      const parsed = stepUpBodySchema.safeParse(request.body);
      if (!parsed.success) {
        throw new AppError('Password is required.', 400, 'VALIDATION_ERROR');
      }

      const user = request.adminUser!;
      const session = request.adminSession!;
      // Key by operator user.id (not session.id) so multiple sessions cannot multiply brute-force budget
      const rateLimitKey = user.id;
      const decision = await stepUpLimiter.consume(
        rateLimitKey,
        STEP_UP_WINDOW_SECONDS,
        STEP_UP_MAX_ATTEMPTS,
      );
      if (!decision.allowed) {
        throw new AppError('Too many step-up attempts. Please try again later.', 429, 'RATE_LIMITED');
      }

      const account = await prisma.account.findFirst({
        where: { userId: user.id, providerId: 'credential' },
        select: { password: true },
      });

      if (!account?.password) {
        throw new AppError('Credential account not found.', 403, 'INVALID_CREDENTIALS');
      }

      const valid = await verifyPassword({
        hash: account.password,
        password: parsed.data.password,
      });

      if (!valid) {
        await writeAuditLog({
          actorId: user.id,
          actorRole: user.role,
          action: 'admin.step_up.failed',
          targetType: 'session',
          targetId: session.id,
          targetUserId: user.id,
          reason: 'Invalid password during step-up verification',
          request,
        }).catch(() => {});
        throw new AppError('Incorrect password.', 403, 'INVALID_CREDENTIALS');
      }

      await stepUpLimiter.clear(rateLimitKey);

      const now = new Date();
      await prisma.session.update({
        where: { id: session.id },
        data: { lastVerifiedAt: now },
      });

      await writeAuditLog({
        actorId: user.id,
        actorRole: user.role,
        action: 'admin.step_up.verified',
        targetType: 'session',
        targetId: session.id,
        targetUserId: user.id,
        reason: 'Operator completed step-up password verification',
        request,
      }).catch(() => {});

      const stepUpValidUntil = new Date(
        now.getTime() + env.ADMIN_STEP_UP_WINDOW_SECONDS * 1000,
      ).toISOString();

      return reply.send({ data: { verified: true, stepUpValidUntil } });
    },
  );

  // Phase 1: Immutable audit explorer
  await app.register(adminAuditRoutes);

  // Phase 2: Core control plane & user moderation
  await app.register(adminOverviewRoutes);
  await app.register(adminUsersRoutes);
  await app.register(adminSessionsRoutes);

  // Phase 3: system/, storage/
  // Phase 4: sync-ops/, settings/
}
