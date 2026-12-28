import { useCallback } from 'react';
import { createFileRoute } from '@tanstack/react-router';
import { SessionsTable, type SessionsSearchState } from '#/features/sessions';

function parsePageParam(raw: unknown): number {
  const num = Number(raw);
  if (!Number.isFinite(num) || num < 1) return 1;
  return Math.min(10_000, Math.floor(num));
}

export const Route = createFileRoute('/_authed/sessions')({
  validateSearch: (raw: Record<string, unknown>): SessionsSearchState => ({
    page: parsePageParam(raw.page),
    ip: typeof raw.ip === 'string' && raw.ip.trim() ? raw.ip.trim().slice(0, 100) : undefined,
  }),
  component: function SessionsRoute() {
    const search = Route.useSearch();
    const navigate = Route.useNavigate();
    const handleSearchChange = useCallback(
      (next: Partial<SessionsSearchState>) =>
        navigate({
          search: (prev) => ({ ...prev, ...next }),
          replace: true,
        }),
      [navigate],
    );
    return <SessionsTable search={search} onSearchChange={handleSearchChange} />;
  },
});
