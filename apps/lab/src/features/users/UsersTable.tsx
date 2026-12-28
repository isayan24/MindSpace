import { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from '@tanstack/react-router';
import type { ColumnDef } from '@tanstack/react-table';
import { Search } from 'lucide-react';
import { DataTable, StatusBadge } from '#/components/data-display';
import { Button, Input, Select } from '#/components/ui';
import { useDebouncedValue } from '#/hooks/useDebouncedValue';
import { formatBytes } from '#/lib/format';
import { useAdminUsers, type AdminUserRow } from './useUsers';

const EMPTY_USERS: AdminUserRow[] = [];

export interface UsersSearchState {
  page: number;
  search?: string;
  role?: string;
  banned?: string;
}

export function UsersTable({
  searchState,
  onSearchChange,
}: {
  searchState: UsersSearchState;
  onSearchChange: (next: Partial<UsersSearchState>) => void;
}) {
  const [searchDraft, setSearchDraft] = useState(searchState.search ?? '');
  const debouncedSearch = useDebouncedValue(searchDraft.trim(), 300);
  const userTypingRef = useRef(false);
  const lastPushedSearchRef = useRef<string | undefined>(searchState.search);

  useEffect(() => {
    if (searchState.search === lastPushedSearchRef.current) {
      // Ignore our own debounced URL commit echoing back so active typing isn't clobbered
      return;
    }
    lastPushedSearchRef.current = searchState.search;
    userTypingRef.current = false;
    setSearchDraft(searchState.search ?? '');
  }, [searchState.search]);

  useEffect(() => {
    if (!userTypingRef.current) return;
    if (debouncedSearch !== searchDraft.trim()) return;
    const normalized = debouncedSearch || undefined;
    if (normalized !== lastPushedSearchRef.current) {
      userTypingRef.current = false;
      lastPushedSearchRef.current = normalized;
      onSearchChange({ search: normalized, page: 1 });
    }
  }, [debouncedSearch, searchDraft, onSearchChange]);

  const query = useAdminUsers({
    page: searchState.page,
    search: searchState.search || undefined,
    role: searchState.role || undefined,
    banned: searchState.banned || undefined,
  });

  const columns = useMemo<ColumnDef<AdminUserRow, unknown>[]>(
    () => [
      {
        header: 'User',
        cell: ({ row }) => (
          <div>
            <Link
              to="/users/$userId"
              params={{ userId: row.original.id }}
              className="font-medium text-[var(--ms-text-primary)] hover:text-[var(--ms-primary)]"
            >
              {row.original.name}
            </Link>
            <div className="text-[12px] text-[var(--ms-text-muted)]">
              {row.original.email}
              {row.original.username ? ` · @${row.original.username}` : ''}
            </div>
          </div>
        ),
      },
      {
        header: 'Role',
        cell: ({ row }) => (
          <StatusBadge tone={row.original.role === 'user' ? 'neutral' : 'primary'}>
            {row.original.role}
          </StatusBadge>
        ),
      },
      {
        header: 'Status',
        cell: ({ row }) => {
          const isActivelyBanned =
            row.original.banned &&
            (!row.original.banExpires ||
              new Date(row.original.banExpires).getTime() > Date.now());
          if (isActivelyBanned) {
            return (
              <StatusBadge tone="danger">
                {row.original.banExpires ? 'Temp Banned' : 'Banned'}
              </StatusBadge>
            );
          }
          if (row.original.restrictions.length > 0) {
            return <StatusBadge tone="warning">Restricted ({row.original.restrictions.length})</StatusBadge>;
          }
          return <StatusBadge tone="success">Active</StatusBadge>;
        },
      },
      {
        header: 'Content',
        cell: ({ row }) => (
          <span className="text-[12px] text-[var(--ms-text-secondary)] tabular-nums">
            {row.original.counts.workspaces} ws · {row.original.counts.resources} items
          </span>
        ),
      },
      {
        header: 'Storage',
        cell: ({ row }) => (
          <span className="font-mono text-[12px] text-[var(--ms-text-secondary)] tabular-nums">
            {formatBytes(row.original.storageUsedBytes)}
          </span>
        ),
      },
      {
        header: 'Joined',
        cell: ({ row }) => (
          <span className="text-[12px] text-[var(--ms-text-muted)] tabular-nums">
            {new Date(row.original.createdAt).toLocaleDateString()}
          </span>
        ),
      },
    ],
    [],
  );

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-[28px] font-semibold tracking-[-0.02em] text-[var(--ms-text-primary)]">
          Users
        </h1>
        <p className="mt-1 text-[13px] text-[var(--ms-text-secondary)]">
          Search accounts, inspect safe metadata counts, and manage bans, restrictions, and quotas.
        </p>
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <div className="relative flex-1 min-w-[220px] max-w-sm">
          <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-[var(--ms-text-muted)]" />
          <Input
            type="text"
            maxLength={200}
            value={searchDraft}
            onChange={(e) => {
              userTypingRef.current = true;
              setSearchDraft(e.target.value);
            }}
            placeholder="Search name, email, username, or ID..."
            className="pl-9"
          />
        </div>

        <Select
          value={searchState.role ?? ''}
          onChange={(e) => onSearchChange({ role: e.target.value || undefined, page: 1 })}
        >
          <option value="">All roles</option>
          <option value="user">user</option>
          <option value="viewer">viewer</option>
          <option value="support">support</option>
          <option value="admin">admin</option>
          <option value="super_admin">super_admin</option>
        </Select>

        <Select
          value={searchState.banned ?? ''}
          onChange={(e) => onSearchChange({ banned: e.target.value || undefined, page: 1 })}
        >
          <option value="">All statuses</option>
          <option value="false">Active only</option>
          <option value="true">Banned only</option>
        </Select>
      </div>

      {query.isError ? (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-[var(--ms-radius-md)] border border-[var(--ms-danger)]/35 bg-[var(--ms-danger-bg)] px-4 py-3 text-[13px] text-[var(--ms-danger-text)]">
          <span>Failed to load users. You may lack permission or the server encountered an error.</span>
          <Button size="sm" variant="secondary" onClick={() => void query.refetch()}>
            Retry
          </Button>
        </div>
      ) : (
        <DataTable
          columns={columns}
          data={query.data?.data ?? EMPTY_USERS}
          isLoading={query.isLoading}
          emptyMessage="No users match your filters."
          pagination={
            query.data?.meta
              ? { ...query.data.meta, onPageChange: (nextPage) => onSearchChange({ page: nextPage }) }
              : undefined
          }
        />
      )}
    </div>
  );
}
