/**
 * Centralized TanStack Query key factory for @mindspace/admin.
 * Prevents mismatched string keys and stale-cache bugs across features.
 */
export const adminKeys = {
  all: ['admin'] as const,
  me: () => [...adminKeys.all, 'me'] as const,
  overview: {
    all: () => [...adminKeys.all, 'overview'] as const,
    summary: () => [...adminKeys.overview.all(), 'summary'] as const,
    trends: (range: '7d' | '30d' | '90d') => [...adminKeys.overview.all(), 'trends', range] as const,
    visits: (range: '7d' | '30d' | '90d') => [...adminKeys.overview.all(), 'visits', range] as const,
  },
  users: {
    all: () => [...adminKeys.all, 'users'] as const,
    list: (params: { page: number; search?: string; role?: string; banned?: string }) =>
      [...adminKeys.users.all(), 'list', params] as const,
    detail: (userId: string) => [...adminKeys.users.all(), 'detail', userId] as const,
  },
  sessions: {
    all: () => [...adminKeys.all, 'sessions'] as const,
    list: (params: { page: number; userId?: string; ipAddress?: string }) =>
      [...adminKeys.sessions.all(), 'list', params] as const,
  },
  audit: {
    all: () => [...adminKeys.all, 'audit'] as const,
    list: (params: { page: number; action?: string; targetType?: string }) =>
      [...adminKeys.audit.all(), 'list', params] as const,
  },
} as const;
