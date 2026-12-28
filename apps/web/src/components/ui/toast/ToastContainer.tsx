import { useToasts, toastStore, type ToastItem } from './toastStore';
import { AlertCircle, CheckCircle2, Info, X } from 'lucide-react';

export function ToastContainer() {
  const toasts = useToasts();

  if (toasts.length === 0) return null;

  return (
    <div
      aria-live="polite"
      aria-atomic="true"
      className="fixed bottom-6 right-6 z-50 flex flex-col gap-2 pointer-events-none max-w-sm w-full"
    >
      {toasts.map((toast) => (
        <ToastItemCard key={toast.id} toast={toast} />
      ))}
    </div>
  );
}

function ToastItemCard({ toast }: { toast: ToastItem }) {
  const isError = toast.type === 'error';
  const isSuccess = toast.type === 'success';

  return (
    <div
      role={isError ? 'alert' : 'status'}
      className={`pointer-events-auto flex items-start gap-3 rounded-card border-[length:var(--theme-border-width,1px)] border-l-[3px] p-3.5 shadow-elevated backdrop-blur-md transition-all animate-in slide-in-from-bottom-3 fade-in duration-200 bg-[var(--surface)] text-[var(--text-primary)] ${
        isError
          ? 'border-[var(--border)] border-l-[#e86a5e]'
          : isSuccess
            ? 'border-[var(--border)] border-l-[#6cc08a]'
            : 'border-[var(--border)] border-l-[var(--primary)]'
      }`}
    >
      <div className="shrink-0 mt-0.5">
        {isError ? (
          <AlertCircle className="h-4 w-4 text-[#e86a5e]" />
        ) : isSuccess ? (
          <CheckCircle2 className="h-4 w-4 text-[#6cc08a]" />
        ) : (
          <Info className="h-4 w-4 text-[var(--primary)]" />
        )}
      </div>

      <div className="flex-1 min-w-0 pr-1">
        <h4 className="font-mono text-[11px] uppercase tracking-[0.06em] font-medium leading-tight text-[var(--text-primary)]">
          {toast.title}
        </h4>
        {toast.message && (
          <p className="mt-1 text-[11.5px] leading-relaxed text-[var(--text-secondary)] line-clamp-3">
            {toast.message}
          </p>
        )}
      </div>

      <button
        type="button"
        onClick={() => toastStore.removeToast(toast.id)}
        className="shrink-0 p-1 text-[var(--text-muted)] hover:bg-[var(--surface-hover)] hover:text-[var(--text-primary)] transition-colors cursor-pointer"
        title="Dismiss"
      >
        <X className="h-3.5 w-3.5" />
      </button>
    </div>
  );
}
