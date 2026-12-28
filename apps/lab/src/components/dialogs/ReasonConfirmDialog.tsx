import { useEffect, useId, useRef, useState, type FormEvent } from 'react';
import { AlertTriangle, X } from 'lucide-react';

/**
 * Mandatory-reason confirmation modal for every mutating admin action.
 * Supports optional typed confirmation (e.g. email or EXECUTE) for destructive actions.
 */
export function ReasonConfirmDialog({
  open,
  title,
  description,
  confirmLabel = 'Confirm',
  tone = 'danger',
  requireMatch,
  isPending = false,
  error,
  onClose,
  onConfirm,
}: {
  open: boolean;
  title: string;
  description: string;
  confirmLabel?: string;
  tone?: 'danger' | 'primary';
  requireMatch?: string;
  isPending?: boolean;
  error?: string | null;
  onClose: () => void;
  onConfirm: (reason: string) => boolean | void | Promise<boolean | void>;
}) {
  const [reason, setReason] = useState('');
  const [matchInput, setMatchInput] = useState('');
  const wasOpenRef = useRef(false);
  const titleId = useId();

  useEffect(() => {
    // Only reset inputs when the dialog transitions closed -> open so background refetches
    // updating title/requireMatch never wipe an operator's typed reason mid-edit.
    if (open && !wasOpenRef.current) {
      setReason('');
      setMatchInput('');
    }
    wasOpenRef.current = open;
  }, [open]);

  useEffect(() => {
    if (!open || isPending) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, isPending, onClose]);

  if (!open) return null;

  const trimmedReason = reason.trim();
  const matchOk = !requireMatch || matchInput.trim() === requireMatch;
  const canSubmit = trimmedReason.length >= 5 && matchOk && !isPending;

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    if (!canSubmit) return;
    try {
      const ok = await onConfirm(trimmedReason);
      // Only clear inputs when the action succeeded (false or thrown error preserves operator text)
      if (ok !== false) {
        setReason('');
        setMatchInput('');
      }
    } catch {
      // Caller displays error message; preserve typed reason for quick retry
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 px-4 backdrop-blur-[2px]"
      onClick={(e) => {
        if (e.target === e.currentTarget && !isPending) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        className="w-full max-w-[460px] rounded-[var(--ms-radius-xl)] border border-[var(--ms-border-default)] bg-[var(--ms-bg-elevated)] p-6 shadow-[var(--ms-shadow-lg)]"
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2.5">
            {tone === 'danger' && (
              <div className="flex h-8 w-8 items-center justify-center rounded-[var(--ms-radius-md)] bg-[var(--ms-danger-bg)] text-[var(--ms-danger-text)]">
                <AlertTriangle className="h-4 w-4" />
              </div>
            )}
            <h2 id={titleId} className="text-[16px] font-semibold text-[var(--ms-text-primary)]">
              {title}
            </h2>
          </div>
          <button
            type="button"
            disabled={isPending}
            onClick={onClose}
            aria-label="Close dialog"
            className="rounded-[var(--ms-radius-sm)] p-1 text-[var(--ms-text-muted)] hover:bg-[var(--ms-bg-hover)] hover:text-[var(--ms-text-primary)] disabled:opacity-50"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <p className="mt-2 text-[13px] text-[var(--ms-text-secondary)]">{description}</p>

        <form onSubmit={handleSubmit} className="mt-4 space-y-3.5">
          <div className="space-y-1.5">
            <label className="block text-[12px] font-medium text-[var(--ms-text-secondary)]">
              Audit reason (min 5 characters)
            </label>
            <textarea
              required
              minLength={5}
              maxLength={500}
              rows={3}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="Explain why this action is being taken..."
              className="w-full rounded-[var(--ms-radius-md)] border border-[var(--ms-border-default)] bg-[var(--ms-bg-input)] px-3 py-2 text-[13px] text-[var(--ms-text-primary)] placeholder:text-[var(--ms-text-muted)] focus:border-[var(--ms-primary)] focus:outline-none focus:ring-[3px] focus:ring-[var(--ms-ring-focus)]"
            />
          </div>

          {requireMatch && (
            <div className="space-y-1.5">
              <label className="block text-[12px] font-medium text-[var(--ms-text-secondary)]">
                Type <code className="font-mono text-[var(--ms-text-primary)]">{requireMatch}</code> to confirm
              </label>
              <input
                type="text"
                value={matchInput}
                onChange={(e) => setMatchInput(e.target.value)}
                placeholder={requireMatch}
                className="h-9 w-full rounded-[var(--ms-radius-md)] border border-[var(--ms-border-default)] bg-[var(--ms-bg-input)] px-3 font-mono text-[13px] text-[var(--ms-text-primary)] focus:border-[var(--ms-primary)] focus:outline-none focus:ring-[3px] focus:ring-[var(--ms-ring-focus)]"
              />
            </div>
          )}

          {error && (
            <div className="rounded-[var(--ms-radius-md)] border border-[var(--ms-danger)]/35 bg-[var(--ms-danger-bg)] px-3 py-2 text-[12px] text-[var(--ms-danger-text)]">
              {error}
            </div>
          )}

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              disabled={isPending}
              onClick={onClose}
              className="h-9 rounded-[var(--ms-radius-md)] border border-[var(--ms-border-default)] bg-[var(--ms-bg-surface)] px-3.5 text-[13px] font-medium text-[var(--ms-text-primary)] hover:bg-[var(--ms-bg-hover)] disabled:opacity-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={!canSubmit}
              className={`h-9 rounded-[var(--ms-radius-md)] px-3.5 text-[13px] font-medium text-white disabled:opacity-50 ${
                tone === 'danger'
                  ? 'bg-[var(--ms-danger)] hover:opacity-90'
                  : 'bg-[var(--ms-primary)] hover:bg-[var(--ms-primary-hover)]'
              }`}
            >
              {isPending ? 'Working...' : confirmLabel}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
