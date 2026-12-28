import type { ReactNode } from 'react';
import type { AdminPermission } from '@mindspace/shared';
import { useAdminSession } from '#/features/auth/useAdminSession';

/**
 * Display-only RBAC guard for UI controls.
 * Security enforcement ALWAYS happens server-side on /api/v1/admin/*.
 */
export function PermissionGate({
  permission,
  fallback = null,
  children,
}: {
  permission: AdminPermission;
  fallback?: ReactNode;
  children: ReactNode;
}) {
  const { data } = useAdminSession();
  const allowed = data?.data.permissions.includes(permission) ?? false;
  return allowed ? <>{children}</> : <>{fallback}</>;
}
