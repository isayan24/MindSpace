import { describe, expect, it } from 'vitest';
import { ADMIN_ERROR_CODES } from '@mindspace/shared';
import {
  assertCanAssignRole,
  assertCanManageUserQuotas,
  assertCanModerateTarget,
  assertNotLastSuperAdmin,
  assertNotSelfAction,
  maskEmailForViewer,
} from './users.policy.js';

describe('admin users moderation policy', () => {
  it('blocks self-moderation actions', () => {
    expect(() => assertNotSelfAction('op-1', 'op-1', 'ban')).toThrowError(/cannot ban their own/i);
    expect(() => assertNotSelfAction('op-1', 'user-2', 'ban')).not.toThrow();
  });

  it('enforces strict role hierarchy for moderation', () => {
    expect(() => assertCanModerateTarget('admin', 'user')).not.toThrow();
    expect(() => assertCanModerateTarget('admin', 'support')).not.toThrow();
    expect(() => assertCanModerateTarget('admin', 'admin')).toThrowError(
      expect.objectContaining({ code: ADMIN_ERROR_CODES.RANK_VIOLATION }),
    );
    expect(() => assertCanModerateTarget('admin', 'super_admin')).toThrowError(
      expect.objectContaining({ code: ADMIN_ERROR_CODES.RANK_VIOLATION }),
    );
    expect(() => assertCanModerateTarget('super_admin', 'admin')).not.toThrow();
  });

  it('restricts role assignment to super_admin only', () => {
    expect(() => assertCanAssignRole('admin', 'user', 'support')).toThrowError(
      expect.objectContaining({ code: ADMIN_ERROR_CODES.ADMIN_FORBIDDEN }),
    );
    expect(() => assertCanAssignRole('super_admin', 'user', 'admin')).not.toThrow();
  });

  it('prevents banning or demoting the last active super_admin', () => {
    expect(() =>
      assertNotLastSuperAdmin('super_admin', 1, 'Cannot ban the last active super_admin.'),
    ).toThrowError(expect.objectContaining({ code: ADMIN_ERROR_CODES.LAST_SUPER_ADMIN }));
    expect(() =>
      assertNotLastSuperAdmin('super_admin', 2, 'Cannot ban the last active super_admin.'),
    ).not.toThrow();
    expect(() => assertNotLastSuperAdmin('admin', 1, 'ignored')).not.toThrow();
  });

  it('masks emails for viewer role while preserving them for support/admin/super_admin', () => {
    expect(maskEmailForViewer('alice@example.com', 'viewer')).toBe('al***@example.com');
    expect(maskEmailForViewer('alice@example.com', 'support')).toBe('alice@example.com');
    expect(maskEmailForViewer('alice@example.com', 'admin')).toBe('alice@example.com');
  });

  it('enforces role hierarchy when modifying another user quotas', () => {
    expect(() => assertCanManageUserQuotas('admin-1', 'admin', 'admin-1', 'admin')).not.toThrow();
    expect(() => assertCanManageUserQuotas('admin-1', 'admin', 'user-1', 'user')).not.toThrow();
    expect(() => assertCanManageUserQuotas('admin-1', 'admin', 'sa-1', 'super_admin')).toThrowError(
      expect.objectContaining({ code: ADMIN_ERROR_CODES.RANK_VIOLATION }),
    );
    expect(() => assertCanManageUserQuotas('admin-1', 'admin', 'admin-2', 'admin')).toThrowError(
      expect.objectContaining({ code: ADMIN_ERROR_CODES.RANK_VIOLATION }),
    );
    expect(() => assertCanManageUserQuotas('sa-1', 'super_admin', 'admin-1', 'admin')).not.toThrow();
  });
});
