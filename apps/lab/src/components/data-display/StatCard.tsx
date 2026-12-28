import type { ReactNode } from 'react';

export function StatCard({
  label,
  value,
  hint,
  icon,
  tone = 'neutral',
}: {
  label: string;
  value: string | number;
  hint?: string;
  icon?: ReactNode;
  tone?: 'neutral' | 'success' | 'warning' | 'danger' | 'primary';
}) {
  const valueTone =
    tone === 'success'
      ? 'text-[var(--ms-success-text)]'
      : tone === 'warning'
        ? 'text-[var(--ms-warning-text)]'
        : tone === 'danger'
          ? 'text-[var(--ms-danger-text)]'
          : tone === 'primary'
            ? 'text-[var(--ms-primary)]'
            : 'text-[var(--ms-text-primary)]';

  return (
    <div className="rounded-[var(--ms-radius-lg)] border border-[var(--ms-border-default)] bg-[var(--ms-bg-surface)] p-4">
      <div className="flex items-center justify-between gap-2">
        <span className="text-[12px] font-medium text-[var(--ms-text-muted)]">{label}</span>
        {icon && <span className="text-[var(--ms-text-muted)]">{icon}</span>}
      </div>
      <div className={`mt-2 text-[24px] font-semibold tracking-[-0.02em] tabular-nums ${valueTone}`}>
        {value}
      </div>
      {hint && <p className="mt-1 text-[12px] text-[var(--ms-text-secondary)]">{hint}</p>}
    </div>
  );
}
