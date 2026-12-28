import { useMemo, useState } from 'react';
import type { ColumnDef } from '@tanstack/react-table';
import { DataTable, StatusBadge } from '#/components/data-display';
import { Button, Select } from '#/components/ui';
import { useAuditLogs, type AuditLogRow } from './useAuditLogs';
import { AuditDetailModal } from './components/AuditDetailModal';

export interface AuditSearchState {
  page: number;
  targetType?: string;
}

export function AuditTable({
  search,
  onSearchChange,
}: {
  search: AuditSearchState;
  onSearchChange: (next: Partial<AuditSearchState>) => void;
}) {
  const [selected, setSelected] = useState<AuditLogRow | null>(null);
  const query = useAuditLogs({ page: search.page, targetType: search.targetType || undefined });

  const columns = useMemo<ColumnDef<AuditLogRow, unknown>[]>(
    () => [
      {
        header: 'Time',
        cell: ({ row }) => (
          <span className="text-[12px] text-[var(--ms-text-secondary)] tabular-nums whitespace-nowrap">
            {new Date(row.original.createdAt).toLocaleString()}
          </span>
        ),
      },
      {
        header: 'Action',
        cell: ({ row }) => (
          <StatusBadge tone={row.original.action.includes('ban') || row.original.action.includes('revoke') ? 'danger' : 'primary'}>
            {row.original.action}
          </StatusBadge>
        ),
      },
      {
        header: 'Actor',
        cell: ({ row }) => (
          <div className="text-[12px]">
            <div className="font-medium text-[var(--ms-text-primary)]">
              {row.original.actor?.name || row.original.actorId}
            </div>
            <div className="text-[var(--ms-text-muted)]">{row.original.actorRole}</div>
          </div>
        ),
      },
      {
        header: 'Target',
        cell: ({ row }) => (
          <span className="font-mono text-[12px] text-[var(--ms-text-secondary)]">
            {row.original.targetType}:{row.original.targetId?.slice(0, 8) || '—'}
          </span>
        ),
      },
      {
        header: 'Reason',
        cell: ({ row }) => (
          <span className="block max-w-[320px] truncate text-[12px] text-[var(--ms-text-secondary)]">
            {row.original.reason}
          </span>
        ),
      },
      {
        header: 'Details',
        cell: ({ row }) => (
          <Button size="sm" variant="secondary" onClick={() => setSelected(row.original)}>
            Inspect
          </Button>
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
            Audit Log
          </h1>
          <p className="mt-1 text-[13px] text-[var(--ms-text-secondary)]">
            Immutable append-only record of operator actions across MindSpace.
          </p>
        </div>

        <Select
          value={search.targetType ?? ''}
          onChange={(e) => onSearchChange({ targetType: e.target.value || undefined, page: 1 })}
        >
          <option value="">All targets</option>
          <option value="user">user</option>
          <option value="session">session</option>
          <option value="setting">setting</option>
          <option value="storage">storage</option>
          <option value="sync">sync</option>
          <option value="system">system</option>
        </Select>
      </div>

      {query.isError ? (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-[var(--ms-radius-md)] border border-[var(--ms-danger)]/35 bg-[var(--ms-danger-bg)] px-4 py-3 text-[13px] text-[var(--ms-danger-text)]">
          <span>Failed to load audit logs. You may lack permission or the server encountered an error.</span>
          <Button size="sm" variant="secondary" onClick={() => void query.refetch()}>
            Retry
          </Button>
        </div>
      ) : (
        <DataTable
          columns={columns}
          data={query.data?.data ?? []}
          isLoading={query.isLoading}
          emptyMessage="No audit entries recorded yet."
          pagination={
            query.data?.meta
              ? { ...query.data.meta, onPageChange: (nextPage) => onSearchChange({ page: nextPage }) }
              : undefined
          }
        />
      )}

      <AuditDetailModal record={selected} onClose={() => setSelected(null)} />
    </div>
  );
}
