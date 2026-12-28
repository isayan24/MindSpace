import { useState, type FormEvent } from 'react';
import { useNavigate } from '@tanstack/react-router';
import { useQueryClient } from '@tanstack/react-query';
import { KeyRound } from 'lucide-react';
import { adminAuthClient } from '#/lib/auth-client';

/**
 * Second-step TOTP or backup-code verification screen.
 */
export function MfaVerifyCard() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [useBackup, setUseBackup] = useState(false);
  const [code, setCode] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setError(null);
    setBusy(true);
    try {
      const cleaned = code.trim();
      const result = useBackup
        ? await adminAuthClient.twoFactor.verifyBackupCode({ code: cleaned })
        : await adminAuthClient.twoFactor.verifyTotp({ code: cleaned });

      if (result.error) {
        setError(result.error.message || 'Invalid code.');
        return;
      }

      await queryClient.cancelQueries();
      queryClient.clear();
      await navigate({ to: '/' });
    } catch {
      setError('Verification failed. Please try again.');
    } finally {
      setBusy(false);
    }
  }

  async function handleSignOut() {
    if (busy) return;
    setError(null);
    setBusy(true);
    try {
      const result = await adminAuthClient.signOut();
      if (result.error) {
        setError(result.error.message || 'Could not sign out. Please try again.');
        return;
      }
      await queryClient.cancelQueries();
      queryClient.clear();
      await navigate({ to: '/login' });
    } catch {
      setError('Could not sign out. Please check your connection and try again.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="min-h-screen flex items-center justify-center bg-[var(--ms-bg-canvas)] px-4">
      <div className="w-full max-w-[400px] rounded-[var(--ms-radius-xl)] border border-[var(--ms-border-default)] bg-[var(--ms-bg-surface)] p-6 shadow-[var(--ms-shadow-lg)]">
        <div className="mb-5 flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-[var(--ms-radius-md)] bg-[var(--ms-primary-subtle)] text-[var(--ms-primary)]">
            <KeyRound className="h-5 w-5" />
          </div>
          <div>
            <h1 className="text-[18px] font-semibold text-[var(--ms-text-primary)]">
              Two-Factor Verification
            </h1>
            <p className="text-[13px] text-[var(--ms-text-secondary)]">
              {useBackup ? 'Enter a one-time backup code' : 'Enter the 6-digit code from your authenticator app'}
            </p>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <input
            type="text"
            inputMode={useBackup ? 'text' : 'numeric'}
            autoComplete="one-time-code"
            required
            value={code}
            onChange={(e) => setCode(e.target.value)}
            placeholder={useBackup ? 'xxxxxxxxxx' : '123456'}
            className="h-10 w-full rounded-[var(--ms-radius-md)] border border-[var(--ms-border-default)] bg-[var(--ms-bg-input)] px-3 font-mono text-[15px] tracking-widest text-[var(--ms-text-primary)] focus:border-[var(--ms-primary)] focus:outline-none focus:ring-[3px] focus:ring-[var(--ms-ring-focus)]"
          />

          {error && (
            <div
              role="alert"
              className="rounded-[var(--ms-radius-md)] border border-[var(--ms-danger)]/35 bg-[var(--ms-danger-bg)] px-3 py-2 text-[13px] text-[var(--ms-danger-text)]"
            >
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={busy}
            className="h-10 w-full rounded-[var(--ms-radius-md)] bg-[var(--ms-primary)] text-[14px] font-medium text-[var(--ms-primary-foreground)] hover:bg-[var(--ms-primary-hover)] disabled:opacity-60"
          >
            {busy ? 'Verifying...' : 'Verify'}
          </button>
        </form>

        <button
          type="button"
          disabled={busy}
          onClick={() => {
            setUseBackup((prev) => !prev);
            setCode('');
            setError(null);
          }}
          className="mt-4 w-full text-center text-[12px] text-[var(--ms-text-secondary)] hover:text-[var(--ms-text-primary)] disabled:opacity-50"
        >
          {useBackup ? 'Use authenticator app code instead' : 'Use a backup code instead'}
        </button>

        <button
          type="button"
          disabled={busy}
          onClick={handleSignOut}
          className="mt-2 w-full text-center text-[12px] text-[var(--ms-text-muted)] hover:text-[var(--ms-text-primary)] disabled:opacity-60"
        >
          Sign out and return to login
        </button>
      </div>
    </div>
  );
}
