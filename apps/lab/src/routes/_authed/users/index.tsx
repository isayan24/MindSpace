import { useCallback } from 'react';
import { createFileRoute } from '@tanstack/react-router';
import { ADMIN_ROLES } from '@mindspace/shared';
import { UsersTable, type UsersSearchState } from '#/features/users';

const ALLOWED_ROLES = new Set<string>(ADMIN_ROLES);

function parsePageParam(raw: unknown): number {
  const num = Number(raw);
  if (!Number.isFinite(num) || num < 1) return 1;
  return Math.min(10_000, Math.floor(num));
}

export const Route = createFileRoute('/_authed/users/')({
  validateSearch: (raw: Record<string, unknown>): UsersSearchState => ({
    page: parsePageParam(raw.page),
    search:
      typeof raw.search === 'string' && raw.search.trim()
        ? raw.search.trim().slice(0, 200)
        : undefined,
    role: typeof raw.role === 'string' && ALLOWED_ROLES.has(raw.role) ? raw.role : undefined,
    banned: raw.banned === 'true' || raw.banned === 'false' ? raw.banned : undefined,
  }),
  component: function UsersRoute() {
    const search = Route.useSearch();
    const navigate = Route.useNavigate();
    const handleSearchChange = useCallback(
      (next: Partial<UsersSearchState>) =>
        navigate({
          search: (prev) => ({ ...prev, ...next }),
          replace: true,
        }),
      [navigate],
    );
    return <UsersTable searchState={search} onSearchChange={handleSearchChange} />;
  },
});
