import { useEffect, useRef, useState, type FormEvent } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { ShieldCheck, X } from 'lucide-react';
import { adminApi } from '#/lib/api';
import { adminKeys } from '#/lib/query-keys';
import { Button, Input } from '#/components/ui';
import { parseApiError } from '#/features/auth/useAdminSession';
import { stepUpStore, useStepUpOpen } from '#/stores/stepUpStore';
import { adminToast } from '#/stores/toastStore';

/**
 * Global step-up re-authentication modal triggered when an endpoint returns
 * `403 STEP_UP_REQUIRED` (stale operator session on high-risk actions).
 */
export function StepUpAuthDialog() {
  const open = useStepUpOpen();
  const queryClient = useQueryClient();
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const requestGenRef = useRef(0);

  useEffect(() => {
    if (!open) {
      requestGenRef.current += 1;
      setPassword('');
      setError(null);
      setSubmitting(false);
    }
  }, [open]);

  useEffect(() => {
    if (!open || submitting) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.stopPropagation();
        event.stopImmediatePropagation();
        stepUpStore.complete(false);
      }
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [open, submitting]);

  if (!open) return null;

  function handleCancel() {
    if (submitting) return;
    requestGenRef.current += 1;
    setPassword('');
    setError(null);
    stepUpStore.complete(false);
  }

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    if (submitting || !password) return;
    setError(null);
    setSubmitting(true);
    const currentGen = ++requestGenRef.current;
    try {
      await adminApi.post('step-up', { json: { password } }).json();
      if (currentGen !== requestGenRef.current) return;
      setPassword('');
      await queryClient.invalidateQueries({ queryKey: adminKeys.me() });
      adminToast.success('Identity re-verified', 'High-risk actions are now unlocked.');
      stepUpStore.complete(true);
    } catch (err) {
      if (currentGen !== requestGenRef.current) return;
      const parsed = await parseApiError(err);
      setError(parsed.message);
    } finally {
      if (currentGen === requestGenRef.current) {
        setSubmitting(false);
      }
    }
  }

  return (
    <div className="fixed inset-0 z-[70] flex items-center justify-center bg-black/75 px-4 backdrop-blur-[2px]">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="step-up-dialog-title"
        className="w-full max-w-[400px] rounded-[var(--ms-radius-xl)] border border-[var(--ms-border-default)] bg-[var(--ms-bg-elevated)] p-6 shadow-[var(--ms-shadow-lg)]"
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-[var(--ms-radius-md)] bg-[var(--ms-primary-subtle)] text-[var(--ms-primary)]">
              <ShieldCheck className="h-4 w-4" />
            </div>
            <h2
              id="step-up-dialog-title"
              className="text-[16px] font-semibold text-[var(--ms-text-primary)]"
            >
              Verify Your Identity
            </h2>
          </div>
          <button
            type="button"
            disabled={submitting}
            onClick={handleCancel}
            aria-label="Cancel verification"
            className="rounded-[var(--ms-radius-sm)] p-1 text-[var(--ms-text-muted)] hover:bg-[var(--ms-bg-hover)] disabled:opacity-50"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <p className="mt-2 text-[13px] text-[var(--ms-text-secondary)]">
          This high-risk action requires fresh verification. Confirm your password to continue.
        </p>

        <form onSubmit={handleSubmit} className="mt-4 space-y-3.5">
          <div>
            <label
              htmlFor="step-up-password"
              className="mb-1.5 block text-[12px] font-medium text-[var(--ms-text-secondary)]"
            >
              Operator password
            </label>
            <Input
              id="step-up-password"
              type="password"
              autoComplete="current-password"
              required
              autoFocus
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••••••••"
            />
          </div>

          {error && (
            <div className="rounded-[var(--ms-radius-md)] border border-[var(--ms-danger)]/35 bg-[var(--ms-danger-bg)] px-3 py-2 text-[12px] text-[var(--ms-danger-text)]">
              {error}
            </div>
          )}

          <div className="flex justify-end gap-2 pt-1">
            <Button type="button" variant="secondary" disabled={submitting} onClick={handleCancel}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" disabled={submitting || !password}>
              {submitting ? 'Verifying...' : 'Verify & Continue'}
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
}
