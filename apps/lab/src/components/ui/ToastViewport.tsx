import { AlertCircle, CheckCircle2, Info, X } from 'lucide-react';
import { toastStore, useToasts } from '#/stores/toastStore';

export function ToastViewport() {
  const toasts = useToasts();
  if (toasts.length === 0) return null;

  return (
    <div
      aria-live="polite"
      className="fixed bottom-4 right-4 z-[60] flex w-full max-w-[360px] flex-col gap-2 pointer-events-none"
    >
      {toasts.map((toast) => {
        const Icon =
          toast.type === 'success'
            ? CheckCircle2
            : toast.type === 'error'
              ? AlertCircle
              : Info;
        const toneClass =
          toast.type === 'success'
            ? 'border-[var(--ms-success)]/35 text-[var(--ms-success-text)]'
            : toast.type === 'error'
              ? 'border-[var(--ms-danger)]/35 text-[var(--ms-danger-text)]'
              : 'border-[var(--ms-info)]/35 text-[var(--ms-info-text)]';

        return (
          <div
            key={toast.id}
            className={`pointer-events-auto flex items-start gap-2.5 rounded-[var(--ms-radius-lg)] border bg-[var(--ms-bg-elevated)] p-3.5 shadow-[var(--ms-shadow-lg)] ${toneClass}`}
          >
            <Icon className="mt-0.5 h-4 w-4 shrink-0" />
            <div className="min-w-0 flex-1">
              <div className="text-[13px] font-medium text-[var(--ms-text-primary)]">
                {toast.title}
              </div>
              {toast.description && (
                <div className="mt-0.5 text-[12px] text-[var(--ms-text-secondary)]">
                  {toast.description}
                </div>
              )}
            </div>
            <button
              type="button"
              onClick={() => toastStore.dismiss(toast.id)}
              aria-label="Dismiss notification"
              className="rounded-[var(--ms-radius-sm)] p-0.5 text-[var(--ms-text-muted)] hover:text-[var(--ms-text-primary)]"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        );
      })}
    </div>
  );
}
