import { lazy, Suspense, useState } from 'react';
import { Ban, FolderTree, HardDrive, Layers, ShieldAlert, Smartphone, Users } from 'lucide-react';
import { StatCard } from '#/components/data-display';
import { Card } from '#/components/ui';
import { formatBytes } from '#/lib/format';
import { useOverviewSummary, useOverviewTrends } from './useOverview';
import { ResourceBreakdownCard } from './components/ResourceBreakdownCard';
import { LandingVisitsCard } from './components/LandingVisitsCard';

const OverviewTrendChart = lazy(() => import('./components/OverviewTrendChart'));

export function OverviewDashboard() {
  const [range, setRange] = useState<'7d' | '30d' | '90d'>('30d');
  const summaryQuery = useOverviewSummary();
  const trendsQuery = useOverviewTrends(range);
  const summary = summaryQuery.data?.data;
  const points = trendsQuery.data?.data.points ?? [];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-[28px] font-semibold tracking-[-0.02em] text-[var(--ms-text-primary)]">
            Overview
          </h1>
          <p className="mt-1 text-[13px] text-[var(--ms-text-secondary)]">
            Live account, content, storage, and session metrics across MindSpace.
          </p>
        </div>
        {summary && (
          <span className="text-[12px] text-[var(--ms-text-muted)] tabular-nums">
            Updated {new Date(summary.generatedAt).toLocaleTimeString()}
          </span>
        )}
      </div>

      {(summaryQuery.isError || trendsQuery.isError) && (
        <div className="rounded-[var(--ms-radius-md)] border border-[var(--ms-danger)]/35 bg-[var(--ms-danger-bg)] px-4 py-3 text-[13px] text-[var(--ms-danger-text)]">
          Failed to load some overview metrics. Check your session or try refreshing.
        </div>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard
          label="Total Users"
          value={summary ? summary.users.total : '—'}
          hint={summary ? `${summary.users.operators} operators` : undefined}
          icon={<Users className="h-4 w-4" />}
        />
        <StatCard
          label="Active Users (24h / 7d)"
          value={summary ? `${summary.users.active24h} / ${summary.users.active7d}` : '—'}
          hint={summary ? `${summary.users.active30d} active in 30d` : undefined}
          tone="success"
        />
        <StatCard
          label="Active Sessions"
          value={summary ? summary.sessions.activeCount : '—'}
          hint="Non-revoked, unexpired"
          icon={<Smartphone className="h-4 w-4" />}
        />
        <StatCard
          label="Total Storage"
          value={summary ? formatBytes(summary.storage.totalBytes) : '—'}
          hint={summary ? `${summary.storage.objectsCount} objects` : undefined}
          icon={<HardDrive className="h-4 w-4" />}
        />
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard
          label="Workspaces / Folders"
          value={summary ? `${summary.content.workspaces} / ${summary.content.nodes}` : '—'}
          icon={<FolderTree className="h-4 w-4" />}
        />
        <StatCard
          label="Resources"
          value={summary ? summary.content.resourcesTotal : '—'}
          hint={summary ? `${summary.content.annotations} annotations · ${summary.content.scratchpads} scratchpads` : undefined}
          icon={<Layers className="h-4 w-4" />}
        />
        <StatCard
          label="Restricted Users"
          value={summary ? summary.users.restricted : '—'}
          tone={summary && summary.users.restricted > 0 ? 'warning' : 'neutral'}
          icon={<ShieldAlert className="h-4 w-4" />}
        />
        <StatCard
          label="Banned Users"
          value={summary ? summary.users.banned : '—'}
          tone={summary && summary.users.banned > 0 ? 'danger' : 'neutral'}
          icon={<Ban className="h-4 w-4" />}
        />
      </div>

      <Card>
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-[16px] font-semibold text-[var(--ms-text-primary)]">
              Signups & Resources Created
            </h2>
            <p className="text-[12px] text-[var(--ms-text-muted)]">Daily UTC activity buckets</p>
          </div>
          <div className="inline-flex rounded-[var(--ms-radius-md)] border border-[var(--ms-border-default)] bg-[var(--ms-bg-elevated)] p-0.5">
            {(['7d', '30d', '90d'] as const).map((option) => (
              <button
                key={option}
                type="button"
                onClick={() => setRange(option)}
                className={`h-7 rounded-[var(--ms-radius-sm)] px-2.5 text-[12px] font-medium transition-colors ${
                  range === option
                    ? 'bg-[var(--ms-primary)] text-white'
                    : 'text-[var(--ms-text-secondary)] hover:text-[var(--ms-text-primary)]'
                }`}
              >
                {option}
              </button>
            ))}
          </div>
        </div>

        <div className="h-[260px] w-full">
          {trendsQuery.isLoading ? (
            <div className="h-full flex items-center justify-center text-[13px] text-[var(--ms-text-muted)]">
              Loading trend data...
            </div>
          ) : (
            <Suspense
              fallback={
                <div className="h-full flex items-center justify-center text-[13px] text-[var(--ms-text-muted)]">
                  Loading chart...
                </div>
              }
            >
              <OverviewTrendChart points={points} />
            </Suspense>
          )}
        </div>
      </Card>

      <LandingVisitsCard />

      {summary && <ResourceBreakdownCard resourcesByType={summary.content.resourcesByType} />}
    </div>
  );
}
