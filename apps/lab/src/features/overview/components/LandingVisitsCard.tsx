import { lazy, Suspense, useState } from 'react';
import { CalendarDays, CalendarRange, Globe } from 'lucide-react';
import { StatCard } from '#/components/data-display';
import { Card } from '#/components/ui';
import { useLandingVisits } from '../useOverview';

const LandingVisitsChart = lazy(() => import('./LandingVisitsChart'));

export function LandingVisitsCard() {
  const [range, setRange] = useState<'7d' | '30d' | '90d'>('30d');
  const visitsQuery = useLandingVisits(range);
  const stats = visitsQuery.data?.data;

  const formatNumber = (value: number | undefined) =>
    value === undefined ? '—' : value.toLocaleString();

  return (
    <Card>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-[16px] font-semibold text-[var(--ms-text-primary)]">
            Landing Page Visits
          </h2>
          <p className="text-[12px] text-[var(--ms-text-muted)]">
            Batched UTC daily counters from usemind.space
            {stats?.lastFlushedAt
              ? ` · Last flushed ${new Date(stats.lastFlushedAt).toLocaleTimeString()}`
              : ''}
            {stats && stats.pendingBuffer > 0
              ? ` · ${stats.pendingBuffer.toLocaleString()} buffered`
              : ''}
          </p>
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

      {visitsQuery.isError && (
        <div className="mb-4 rounded-[var(--ms-radius-md)] border border-[var(--ms-danger)]/35 bg-[var(--ms-danger-bg)] px-3 py-2 text-[12px] text-[var(--ms-danger-text)]">
          Failed to load landing page visit metrics.
        </div>
      )}

      <div className="mb-4 grid grid-cols-1 sm:grid-cols-3 gap-4">
        <StatCard
          label="Total Visits"
          value={formatNumber(stats?.total)}
          hint="Shown on public landing page"
          icon={<Globe className="h-4 w-4" />}
        />
        <StatCard
          label="Last 7 Days"
          value={formatNumber(stats?.last7Days)}
          hint="Rolling UTC window (private)"
          icon={<CalendarDays className="h-4 w-4" />}
        />
        <StatCard
          label="Last 30 Days"
          value={formatNumber(stats?.last30Days)}
          hint="Rolling UTC window (private)"
          icon={<CalendarRange className="h-4 w-4" />}
        />
      </div>

      <div className="h-[220px] w-full">
        {visitsQuery.isLoading ? (
          <div className="h-full flex items-center justify-center text-[13px] text-[var(--ms-text-muted)]">
            Loading visit trend data...
          </div>
        ) : (
          <Suspense
            fallback={
              <div className="h-full flex items-center justify-center text-[13px] text-[var(--ms-text-muted)]">
                Loading chart...
              </div>
            }
          >
            <LandingVisitsChart points={stats?.points ?? []} />
          </Suspense>
        )}
      </div>
    </Card>
  );
}
