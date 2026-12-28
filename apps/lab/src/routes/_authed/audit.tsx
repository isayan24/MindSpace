import { useCallback } from 'react';
import { createFileRoute } from '@tanstack/react-router';
import { AuditTable, type AuditSearchState } from '#/features/audit';

const ALLOWED_TARGET_TYPES = new Set([
  'user',
  'session',
  'system',
  'storage',
  'sync',
  'setting',
]);

function parsePageParam(raw: unknown): number {
  const num = Number(raw);
  if (!Number.isFinite(num) || num < 1) return 1;
  return Math.min(10_000, Math.floor(num));
}

export const Route = createFileRoute('/_authed/audit')({
  validateSearch: (raw: Record<string, unknown>): AuditSearchState => ({
    page: parsePageParam(raw.page),
    targetType:
      typeof raw.targetType === 'string' && ALLOWED_TARGET_TYPES.has(raw.targetType)
        ? raw.targetType
        : undefined,
  }),
  component: function AuditRoute() {
    const search = Route.useSearch();
    const navigate = Route.useNavigate();
    const handleSearchChange = useCallback(
      (next: Partial<AuditSearchState>) =>
        navigate({
          search: (prev) => ({ ...prev, ...next }),
          replace: true,
        }),
      [navigate],
    );
    return <AuditTable search={search} onSearchChange={handleSearchChange} />;
  },
});
