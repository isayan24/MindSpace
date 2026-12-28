import { useEffect, useId } from 'react';
import { X } from 'lucide-react';
import type { AuditLogRow } from '../useAuditLogs';

export function AuditDetailModal({
  record,
  onClose,
}: {
  record: AuditLogRow | null;
  onClose: () => void;
}) {
  const titleId = useId();

  useEffect(() => {
    if (!record) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [record, onClose]);

  if (!record) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 px-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        className="w-full max-w-[680px] rounded-[var(--ms-radius-xl)] border border-[var(--ms-border-default)] bg-[var(--ms-bg-elevated)] p-6 shadow-[var(--ms-shadow-lg)]"
      >
        <div className="mb-4 flex items-start justify-between gap-3">
          <div>
            <h2 id={titleId} className="text-[16px] font-semibold text-[var(--ms-text-primary)]">
              {record.action}
            </h2>
            <p className="font-mono text-[12px] text-[var(--ms-text-muted)]">
              {record.id} · {new Date(record.createdAt).toISOString()}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close audit detail"
            className="rounded-[var(--ms-radius-sm)] p-1 text-[var(--ms-text-muted)] hover:bg-[var(--ms-bg-hover)]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <p className="mb-4 text-[13px] text-[var(--ms-text-secondary)]">
          <strong className="text-[var(--ms-text-primary)]">Reason:</strong> {record.reason}
        </p>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          <div>
            <div className="mb-1 text-[11px] font-medium text-[var(--ms-text-muted)]">Before</div>
            <pre className="max-h-64 overflow-auto rounded-[var(--ms-radius-md)] border border-[var(--ms-border-default)] bg-[var(--ms-bg-canvas)] p-3 font-mono text-[11px] text-[var(--ms-text-secondary)]">
              {JSON.stringify(record.beforeState, null, 2)}
            </pre>
          </div>
          <div>
            <div className="mb-1 text-[11px] font-medium text-[var(--ms-text-muted)]">After</div>
            <pre className="max-h-64 overflow-auto rounded-[var(--ms-radius-md)] border border-[var(--ms-border-default)] bg-[var(--ms-bg-canvas)] p-3 font-mono text-[11px] text-[var(--ms-text-secondary)]">
              {JSON.stringify(record.afterState, null, 2)}
            </pre>
          </div>
        </div>
      </div>
    </div>
  );
}
