import type { ReactNode } from 'react';

export type BadgeTone = 'neutral' | 'success' | 'warning' | 'danger' | 'info' | 'primary';

const TONE_CLASSES: Record<BadgeTone, string> = {
  neutral: 'bg-[var(--ms-bg-elevated)] text-[var(--ms-text-secondary)] border-[var(--ms-border-default)]',
  success: 'bg-[var(--ms-success-bg)] text-[var(--ms-success-text)] border-[var(--ms-success)]/25',
  warning: 'bg-[var(--ms-warning-bg)] text-[var(--ms-warning-text)] border-[var(--ms-warning)]/25',
  danger: 'bg-[var(--ms-danger-bg)] text-[var(--ms-danger-text)] border-[var(--ms-danger)]/25',
  info: 'bg-[var(--ms-info-bg)] text-[var(--ms-info-text)] border-[var(--ms-info)]/25',
  primary: 'bg-[var(--ms-primary-subtle)] text-[var(--ms-text-primary)] border-[var(--ms-primary)]/30',
};

export function StatusBadge({ tone = 'neutral', children }: { tone?: BadgeTone; children: ReactNode }) {
  return (
    <span
      className={`inline-flex items-center rounded-[var(--ms-radius-sm)] border px-2 py-0.5 text-[11px] font-medium whitespace-nowrap ${TONE_CLASSES[tone]}`}
    >
      {children}
    </span>
  );
}
