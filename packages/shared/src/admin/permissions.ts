/**
 * MindSpace Admin RBAC roles and permission matrix.
 * Single source of truth shared between @mindspace/api and @mindspace/admin.
 */

export const ADMIN_ROLES = ['user', 'viewer', 'support', 'admin', 'super_admin'] as const;
export type AdminRole = (typeof ADMIN_ROLES)[number];

export const OPERATOR_ROLES = ['viewer', 'support', 'admin', 'super_admin'] as const;
export type OperatorRole = (typeof OPERATOR_ROLES)[number];

export const ROLE_RANK: Record<AdminRole, number> = {
  user: 0,
  viewer: 10,
  support: 20,
  admin: 30,
  super_admin: 40,
};

export const ADMIN_PERMISSIONS = [
  'admin:overview:read',
  'admin:users:read',
  'admin:users:restrict',
  'admin:users:ban',
  'admin:users:quota',
  'admin:users:role',
  'admin:sessions:read',
  'admin:sessions:revoke',
  'admin:system:read',
  'admin:storage:read',
  'admin:storage:cleanup',
  'admin:sync:read',
  'admin:sync:cleanup',
  'admin:settings:read',
  'admin:settings:write',
  'admin:audit:read',
] as const;

export type AdminPermission = (typeof ADMIN_PERMISSIONS)[number];

export const ROLE_PERMISSIONS: Record<AdminRole, readonly AdminPermission[]> = {
  user: [],
  viewer: [
    'admin:overview:read',
    'admin:users:read',
    'admin:system:read',
    'admin:storage:read',
    'admin:sync:read',
    'admin:settings:read',
  ],
  support: [
    'admin:overview:read',
    'admin:users:read',
    'admin:sessions:read',
    'admin:sessions:revoke',
    'admin:system:read',
    'admin:storage:read',
    'admin:sync:read',
    'admin:settings:read',
    'admin:audit:read',
  ],
  admin: [
    'admin:overview:read',
    'admin:users:read',
    'admin:users:restrict',
    'admin:users:ban',
    'admin:users:quota',
    'admin:sessions:read',
    'admin:sessions:revoke',
    'admin:system:read',
    'admin:storage:read',
    'admin:storage:cleanup',
    'admin:sync:read',
    'admin:sync:cleanup',
    'admin:settings:read',
    'admin:settings:write',
    'admin:audit:read',
  ],
  super_admin: ADMIN_PERMISSIONS,
};

export function isOperatorRole(role: string): role is OperatorRole {
  return (OPERATOR_ROLES as readonly string[]).includes(role);
}

export function hasPermission(role: AdminRole, permission: AdminPermission): boolean {
  return ROLE_PERMISSIONS[role]?.includes(permission) ?? false;
}

export function canActOnTarget(actorRole: AdminRole, targetRole: AdminRole): boolean {
  return ROLE_RANK[actorRole] > ROLE_RANK[targetRole];
}
