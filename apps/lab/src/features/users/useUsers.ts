import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { AdminRole, UserRestriction } from '@mindspace/shared';
import { adminApi } from '#/lib/api';
import { adminKeys } from '#/lib/query-keys';
import { adminToast } from '#/stores/toastStore';

export interface AdminUserRow {
  id: string;
  email: string;
  username: string | null;
  name: string;
  emailVerified: boolean;
  role: AdminRole;
  banned: boolean;
  isActivelyBanned?: boolean;
  banReason: string | null;
  banExpires: string | null;
  restrictions: UserRestriction[];
  storageQuotaBytes: string | null;
  storageUsedBytes: string;
  workspaceLimit: number | null;
  twoFactorEnabled: boolean;
  createdAt: string;
  counts: {
    workspaces: number;
    resources: number;
    sessions: number;
  };
}

export interface AdminUserDetail extends Omit<AdminUserRow, 'counts' | 'storageUsedBytes'> {
  restrictionReason: string | null;
  restrictedAt: string | null;
  stats: {
    workspaces: number;
    nodes: number;
    resourcesTotal: number;
    resourcesByType: Record<string, number>;
    annotations: number;
    scratchpads: number;
    objectsCount: number;
    storageUsedBytes: string;
    activeSessions: number;
  };
}

export function useAdminUsers(params: {
  page: number;
  search?: string;
  role?: string;
  banned?: string;
}) {
  return useQuery({
    queryKey: adminKeys.users.list(params),
    queryFn: ({ signal }) => {
      const searchParams: Record<string, string> = { page: String(params.page), limit: '25' };
      if (params.search) searchParams.search = params.search;
      if (params.role) searchParams.role = params.role;
      if (params.banned) searchParams.banned = params.banned;
      return adminApi
        .get('users', { searchParams, signal })
        .json<{
          data: AdminUserRow[];
          meta: { page: number; limit: number; total: number; hasNextPage: boolean };
        }>();
    },
  });
}

export function useAdminUserDetail(userId: string) {
  return useQuery({
    queryKey: adminKeys.users.detail(userId),
    queryFn: ({ signal }) =>
      adminApi.get(`users/${encodeURIComponent(userId)}`, { signal }).json<{ data: AdminUserDetail }>(),
  });
}

export function useBanUser(userId: string) {
  const qc = useQueryClient();
  const encodedId = encodeURIComponent(userId);
  return useMutation({
    mutationFn: (body: { reason: string; expiresAt?: string | null }) =>
      adminApi.post(`users/${encodedId}/ban`, { json: body }).json<{
        data: { sessionsRevoked: number };
      }>(),
    onSuccess: (res) => {
      adminToast.success('User banned', `${res.data.sessionsRevoked} active session(s) revoked.`);
      qc.invalidateQueries({ queryKey: adminKeys.users.all() });
      qc.invalidateQueries({ queryKey: adminKeys.sessions.all() });
      qc.invalidateQueries({ queryKey: adminKeys.overview.summary() });
      qc.invalidateQueries({ queryKey: adminKeys.audit.all() });
    },
  });
}

export function useUnbanUser(userId: string) {
  const qc = useQueryClient();
  const encodedId = encodeURIComponent(userId);
  return useMutation({
    mutationFn: (body: { reason: string }) =>
      adminApi.post(`users/${encodedId}/unban`, { json: body }).json(),
    onSuccess: () => {
      adminToast.success('User unbanned');
      qc.invalidateQueries({ queryKey: adminKeys.users.all() });
      qc.invalidateQueries({ queryKey: adminKeys.overview.summary() });
      qc.invalidateQueries({ queryKey: adminKeys.audit.all() });
    },
  });
}

export function useUpdateRestrictions(userId: string) {
  const qc = useQueryClient();
  const encodedId = encodeURIComponent(userId);
  return useMutation({
    mutationFn: (body: { restrictions: UserRestriction[]; reason: string }) =>
      adminApi.patch(`users/${encodedId}/restrictions`, { json: body }).json(),
    onSuccess: () => {
      adminToast.success('Restrictions updated');
      qc.invalidateQueries({ queryKey: adminKeys.users.all() });
      qc.invalidateQueries({ queryKey: adminKeys.overview.summary() });
      qc.invalidateQueries({ queryKey: adminKeys.audit.all() });
    },
  });
}

export function useUpdateQuotas(userId: string) {
  const qc = useQueryClient();
  const encodedId = encodeURIComponent(userId);
  return useMutation({
    mutationFn: (body: { storageQuotaBytes?: number | null; workspaceLimit?: number | null; reason: string }) =>
      adminApi.patch(`users/${encodedId}/quotas`, { json: body }).json(),
    onSuccess: () => {
      adminToast.success('Quotas updated');
      qc.invalidateQueries({ queryKey: adminKeys.users.all() });
      qc.invalidateQueries({ queryKey: adminKeys.audit.all() });
    },
  });
}

export function useUpdateRole(userId: string) {
  const qc = useQueryClient();
  const encodedId = encodeURIComponent(userId);
  return useMutation({
    mutationFn: (body: { role: AdminRole; reason: string }) =>
      adminApi.patch(`users/${encodedId}/role`, { json: body }).json(),
    onSuccess: (_res, vars) => {
      adminToast.success('Role updated', `Assigned role: ${vars.role}`);
      qc.invalidateQueries({ queryKey: adminKeys.users.all() });
      qc.invalidateQueries({ queryKey: adminKeys.overview.summary() });
      qc.invalidateQueries({ queryKey: adminKeys.audit.all() });
    },
  });
}
