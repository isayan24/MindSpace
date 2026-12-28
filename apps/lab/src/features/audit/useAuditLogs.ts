import { useQuery } from '@tanstack/react-query';
import { adminApi } from '#/lib/api';
import { adminKeys } from '#/lib/query-keys';

export interface AuditLogRow {
  id: string;
  actorId: string;
  actorRole: string;
  action: string;
  targetType: string;
  targetId: string | null;
  targetUserId: string | null;
  reason: string;
  beforeState: unknown;
  afterState: unknown;
  ipAddress: string | null;
  userAgent: string | null;
  requestId: string | null;
  createdAt: string;
  actor?: {
    id: string;
    email: string;
    username: string | null;
    name: string;
    role: string;
  };
}

export function useAuditLogs(params: { page: number; action?: string; targetType?: string }) {
  return useQuery({
    queryKey: adminKeys.audit.list(params),
    queryFn: ({ signal }) => {
      const searchParams: Record<string, string> = { page: String(params.page), limit: '25' };
      if (params.action) searchParams.action = params.action;
      if (params.targetType) searchParams.targetType = params.targetType;
      return adminApi
        .get('audit', { searchParams, signal })
        .json<{
          data: AuditLogRow[];
          meta: { page: number; limit: number; total: number; hasNextPage: boolean };
        }>();
    },
  });
}
