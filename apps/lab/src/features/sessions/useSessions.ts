import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { adminApi } from '#/lib/api';
import { adminKeys } from '#/lib/query-keys';
import { adminToast } from '#/stores/toastStore';

export interface AdminSessionRow {
  id: string;
  userId: string;
  ipAddress: string | null;
  userAgent: string | null;
  createdAt: string;
  updatedAt: string;
  expiresAt: string;
  user: {
    id: string;
    email: string;
    username: string | null;
    name: string;
    role: string;
    banned: boolean;
  };
}

export function useAdminSessions(params: { page: number; userId?: string; ipAddress?: string }) {
  return useQuery({
    queryKey: adminKeys.sessions.list(params),
    queryFn: ({ signal }) => {
      const searchParams: Record<string, string> = { page: String(params.page), limit: '25' };
      if (params.userId) searchParams.userId = params.userId;
      if (params.ipAddress) searchParams.ipAddress = params.ipAddress;
      return adminApi
        .get('sessions', { searchParams, signal })
        .json<{
          data: AdminSessionRow[];
          meta: { page: number; limit: number; total: number; hasNextPage: boolean };
        }>();
    },
  });
}

export function useRevokeSession() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ sessionId, reason }: { sessionId: string; reason: string }) =>
      adminApi.post(`sessions/${encodeURIComponent(sessionId)}/revoke`, { json: { reason } }).json(),
    onSuccess: () => {
      adminToast.success('Session revoked');
      qc.invalidateQueries({ queryKey: adminKeys.sessions.all() });
      qc.invalidateQueries({ queryKey: adminKeys.users.all() });
      qc.invalidateQueries({ queryKey: adminKeys.overview.summary() });
      qc.invalidateQueries({ queryKey: adminKeys.audit.all() });
    },
  });
}

export function useRevokeAllUserSessions() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ userId, reason }: { userId: string; reason: string }) =>
      adminApi.post(`users/${encodeURIComponent(userId)}/sessions/revoke-all`, { json: { reason } }).json<{
        data: { sessionsRevoked: number };
      }>(),
    onSuccess: (res) => {
      adminToast.success('All sessions revoked', `${res.data.sessionsRevoked} session(s) signed out.`);
      qc.invalidateQueries({ queryKey: adminKeys.sessions.all() });
      qc.invalidateQueries({ queryKey: adminKeys.users.all() });
      qc.invalidateQueries({ queryKey: adminKeys.overview.summary() });
      qc.invalidateQueries({ queryKey: adminKeys.audit.all() });
    },
  });
}
