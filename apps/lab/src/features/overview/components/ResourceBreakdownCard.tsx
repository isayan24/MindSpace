import { Card } from '#/components/ui';

export function ResourceBreakdownCard({ resourcesByType }: { resourcesByType: Record<string, number> }) {
  return (
    <Card>
      <h2 className="mb-3 text-[15px] font-semibold text-[var(--ms-text-primary)]">
        Resources by Type
      </h2>
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
        {Object.entries(resourcesByType).map(([type, count]) => (
          <div
            key={type}
            className="rounded-[var(--ms-radius-md)] border border-[var(--ms-border-subtle)] bg-[var(--ms-bg-elevated)]/60 p-3"
          >
            <div className="text-[11px] font-medium text-[var(--ms-text-muted)]">{type}</div>
            <div className="mt-1 text-[18px] font-semibold tabular-nums text-[var(--ms-text-primary)]">
              {count}
            </div>
          </div>
        ))}
      </div>
    </Card>
  );
}
