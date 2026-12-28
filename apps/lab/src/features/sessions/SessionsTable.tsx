import { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from '@tanstack/react-router';
import type { ColumnDef } from '@tanstack/react-table';
import { LogOut } from 'lucide-react';
import { DataTable, StatusBadge } from '#/components/data-display';
import { ReasonConfirmDialog } from '#/components/dialogs';
import { PermissionGate } from '#/components/guards';
import { Button, Input } from '#/components/ui';
import { parseApiError } from '#/features/auth/useAdminSession';
import { useDebouncedValue } from '#/hooks/useDebouncedValue';
import { useAdminSessions, useRevokeSession, type AdminSessionRow } from './useSessions';

export interface SessionsSearchState {
  page: number;
  ip?: string;
}

export function SessionsTable({
  search,
  onSearchChange,
}: {
  search: SessionsSearchState;
  onSearchChange: (next: Partial<SessionsSearchState>) => void;
}) {
  const [ipDraft, setIpDraft] = useState(search.ip ?? '');
  const debouncedIp = useDebouncedValue(ipDraft.trim(), 300);
  const userTypingRef = useRef(false);
  const lastPushedIpRef = useRef<string | undefined>(search.ip);
  const [target, setTarget] = useState<AdminSessionRow | null>(null);
  const [dialogError, setDialogError] = useState<string | null>(null);

  useEffect(() => {
    if (search.ip === lastPushedIpRef.current) {
      return;
    }
    lastPushedIpRef.current = search.ip;
    userTypingRef.current = false;
    setIpDraft(search.ip ?? '');
  }, [search.ip]);

  useEffect(() => {
    if (!userTypingRef.current) return;
    if (debouncedIp !== ipDraft.trim()) return;
    const normalized = debouncedIp || undefined;
    if (normalized !== lastPushedIpRef.current) {
      userTypingRef.current = false;
      lastPushedIpRef.current = normalized;
      onSearchChange({ ip: normalized, page: 1 });
    }
  }, [debouncedIp, ipDraft, onSearchChange]);

  const query = useAdminSessions({ page: search.page, ipAddress: search.ip || undefined });
  const revokeMutation = useRevokeSession();

  const columns = useMemo<ColumnDef<AdminSessionRow, unknown>[]>(
    () => [
      {
        header: 'User',
        cell: ({ row }) => (
          <div>
            <Link
              to="/users/$userId"
              params={{ userId: row.original.user.id }}
              className="font-medium text-[var(--ms-text-primary)] hover:text-[var(--ms-primary)]"
            >
              {row.original.user.name}
            </Link>
            <div className="text-[12px] text-[var(--ms-text-muted)]">{row.original.user.email}</div>
          </div>
        ),
      },
      {
        header: 'Role',
        cell: ({ row }) => (
          <StatusBadge tone={row.original.user.role === 'user' ? 'neutral' : 'primary'}>
            {row.original.user.role}
          </StatusBadge>
        ),
      },
      {
        header: 'IP Address',
        cell: ({ row }) => (
          <span className="font-mono text-[12px] text-[var(--ms-text-secondary)]">
            {row.original.ipAddress || '—'}
          </span>
        ),
      },
      {
        header: 'Expires',
        cell: ({ row }) => (
          <span className="text-[12px] text-[var(--ms-text-secondary)] tabular-nums">
            {new Date(row.original.expiresAt).toLocaleString()}
          </span>
        ),
      },
      {
        header: 'Actions',
        cell: ({ row }) => (
          <PermissionGate permission="admin:sessions:revoke">
            <Button
              size="sm"
              variant="dangerOutline"
              onClick={() => {
                setDialogError(null);
                setTarget(row.original);
              }}
            >
              <LogOut className="h-3.5 w-3.5" />
              Revoke
            </Button>
          </PermissionGate>
        ),
      },
    ],
    [],
  );

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-[28px] font-semibold tracking-[-0.02em] text-[var(--ms-text-primary)]">
            Active Sessions
          </h1>
          <p className="mt-1 text-[13px] text-[var(--ms-text-secondary)]">
            Inspect active sessions and force-logout devices immediately. Raw tokens are never exposed.
          </p>
        </div>
        <Input
          type="text"
          maxLength={100}
          value={ipDraft}
          onChange={(e) => {
            userTypingRef.current = true;
            setIpDraft(e.target.value);
          }}
          placeholder="Filter by IP..."
          className="w-56 font-mono"
        />
      </div>

      {query.isError ? (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-[var(--ms-radius-md)] border border-[var(--ms-danger)]/35 bg-[var(--ms-danger-bg)] px-4 py-3 text-[13px] text-[var(--ms-danger-text)]">
          <span>Failed to load sessions. You may lack permission or the server encountered an error.</span>
          <Button size="sm" variant="secondary" onClick={() => void query.refetch()}>
            Retry
          </Button>
        </div>
      ) : (
        <DataTable
          columns={columns}
          data={query.data?.data ?? []}
          isLoading={query.isLoading}
          emptyMessage="No active sessions match your filter."
          pagination={
            query.data?.meta
              ? { ...query.data.meta, onPageChange: (nextPage) => onSearchChange({ page: nextPage }) }
              : undefined
          }
        />
      )}

      <ReasonConfirmDialog
        open={Boolean(target)}
        title="Force-revoke session?"
        description={`This will immediately sign out ${target?.user.email ?? 'this user'} on this device.`}
        confirmLabel="Revoke session"
        isPending={revokeMutation.isPending}
        error={dialogError}
        onClose={() => {
          if (!revokeMutation.isPending) setTarget(null);
        }}
        onConfirm={async (reason) => {
          if (!target) return false;
          setDialogError(null);
          try {
            await revokeMutation.mutateAsync({ sessionId: target.id, reason });
            setTarget(null);
            return true;
          } catch (err) {
            const parsed = await parseApiError(err);
            setDialogError(parsed.message);
            return false;
          }
        }}
      />
    </div>
  );
}
