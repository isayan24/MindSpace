import { ADMIN_ERROR_CODES, canActOnTarget, type AdminRole } from '@mindspace/shared';
import { AppError } from '../../../core/errors/index.js';

/**
 * Pure moderation hierarchy rules — unit-testable with zero DB dependency.
 */
export function assertNotSelfAction(actorId: string, targetUserId: string, actionLabel: string): void {
  if (actorId === targetUserId) {
    throw new AppError(
      `Operators cannot ${actionLabel} their own account.`,
      403,
      ADMIN_ERROR_CODES.SELF_ACTION_BLOCKED,
    );
  }
}

export function assertCanModerateTarget(actorRole: AdminRole, targetRole: AdminRole): void {
  if (actorRole === 'super_admin' && targetRole !== 'super_admin') return;
  if (!canActOnTarget(actorRole, targetRole)) {
    throw new AppError(
      'You cannot moderate a user with an equal or higher role.',
      403,
      ADMIN_ERROR_CODES.RANK_VIOLATION,
    );
  }
}

export function assertCanAssignRole(
  actorRole: AdminRole,
  _targetCurrentRole: AdminRole,
  _nextRole: AdminRole,
): void {
  if (actorRole !== 'super_admin') {
    throw new AppError(
      'Only super_admin operators can change account roles.',
      403,
      ADMIN_ERROR_CODES.ADMIN_FORBIDDEN,
    );
  }
  // Demoting another super_admin is allowed only when at least one active super_admin remains
  // (enforced by assertNotLastSuperAdmin inside the transaction).
}

export function assertCanManageUserQuotas(
  actorId: string,
  actorRole: AdminRole,
  targetUserId: string,
  targetRole: AdminRole,
): void {
  if (actorId === targetUserId) return;
  assertCanModerateTarget(actorRole, targetRole);
}

export function assertNotLastSuperAdmin(
  targetCurrentRole: AdminRole,
  activeSuperAdminCount: number,
  reason: string,
): void {
  if (targetCurrentRole === 'super_admin' && activeSuperAdminCount <= 1) {
    throw new AppError(reason, 409, ADMIN_ERROR_CODES.LAST_SUPER_ADMIN);
  }
}

export function maskEmailForViewer(email: string, actorRole: AdminRole): string {
  if (actorRole !== 'viewer') return email;
  const [local, domain] = email.split('@');
  if (!local || !domain) return '***';
  const visible = local.slice(0, Math.min(2, local.length));
  return `${visible}***@${domain}`;
}
