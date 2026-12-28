import { useState, type FormEvent } from 'react';
import { useNavigate } from '@tanstack/react-router';
import { useQueryClient } from '@tanstack/react-query';
import { ShieldAlert } from 'lucide-react';
import { adminAuthClient } from '#/lib/auth-client';

/**
 * Mandatory TOTP enrollment flow (required in production when twoFactorEnabled is false).
 */
export function MfaSetupCard() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [password, setPassword] = useState('');
  const [totpUri, setTotpUri] = useState<string | null>(null);
  const [backupCodes, setBackupCodes] = useState<string[]>([]);
  const [code, setCode] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function handleEnable(event: FormEvent) {
    event.preventDefault();
    setError(null);
    setBusy(true);
    try {
      const result = await adminAuthClient.twoFactor.enable({ password });
      if (result.error || !result.data || !('totpURI' in result.data)) {
        setError(result.error?.message || 'Could not start TOTP enrollment.');
        return;
      }
      setTotpUri(result.data.totpURI);
      setBackupCodes(result.data.backupCodes ?? []);
    } catch {
      setError('Failed to start 2FA enrollment.');
    } finally {
      setBusy(false);
    }
  }

  async function handleVerify(event: FormEvent) {
    event.preventDefault();
    setError(null);
    setBusy(true);
    try {
      const result = await adminAuthClient.twoFactor.verifyTotp({ code: code.trim() });
      if (result.error) {
        setError(result.error.message || 'Invalid verification code.');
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
    <div className="min-h-screen flex items-center justify-center bg-[var(--ms-bg-canvas)] px-4 py-8">
      <div className="w-full max-w-[460px] rounded-[var(--ms-radius-xl)] border border-[var(--ms-border-default)] bg-[var(--ms-bg-surface)] p-6 shadow-[var(--ms-shadow-lg)]">
        <div className="mb-5 flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-[var(--ms-radius-md)] bg-[var(--ms-warning-bg)] text-[var(--ms-warning-text)]">
            <ShieldAlert className="h-5 w-5" />
          </div>
          <div>
            <h1 className="text-[18px] font-semibold text-[var(--ms-text-primary)]">
              Enable Two-Factor Authentication
            </h1>
            <p className="text-[13px] text-[var(--ms-text-secondary)]">
              Required for all production operator accounts
            </p>
          </div>
        </div>

        {!totpUri ? (
          <form onSubmit={handleEnable} className="space-y-4">
            <div className="space-y-1.5">
              <label
                htmlFor="mfa-setup-password"
                className="block text-[12px] font-medium text-[var(--ms-text-secondary)]"
              >
                Confirm your password to generate a TOTP secret
              </label>
              <input
                id="mfa-setup-password"
                type="password"
                required
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="h-10 w-full rounded-[var(--ms-radius-md)] border border-[var(--ms-border-default)] bg-[var(--ms-bg-input)] px-3 text-[14px] text-[var(--ms-text-primary)] focus:border-[var(--ms-primary)] focus:outline-none focus:ring-[3px] focus:ring-[var(--ms-ring-focus)]"
              />
            </div>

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
              {busy ? 'Generating...' : 'Generate TOTP secret'}
            </button>
          </form>
        ) : (
          <form onSubmit={handleVerify} className="space-y-4">
            <div className="space-y-2 rounded-[var(--ms-radius-lg)] border border-[var(--ms-border-default)] bg-[var(--ms-bg-elevated)] p-3">
              <p className="text-[12px] font-medium text-[var(--ms-text-secondary)]">
                Add this URI to your authenticator app (1Password, Bitwarden, Authy):
              </p>
              <code className="block break-all rounded-[var(--ms-radius-sm)] bg-[var(--ms-bg-canvas)] p-2 font-mono text-[11px] text-[var(--ms-text-primary)]">
                {totpUri}
              </code>
            </div>

            {backupCodes.length > 0 && (
              <div className="space-y-2 rounded-[var(--ms-radius-lg)] border border-[var(--ms-warning)]/35 bg-[var(--ms-warning-bg)] p-3">
                <p className="text-[12px] font-medium text-[var(--ms-warning-text)]">
                  Save these one-time backup codes offline now:
                </p>
                <div className="grid grid-cols-2 gap-1.5 font-mono text-[12px] text-[var(--ms-text-primary)]">
                  {backupCodes.map((c) => (
                    <span key={c} className="rounded bg-[var(--ms-bg-canvas)] px-2 py-1 text-center">
                      {c}
                    </span>
                  ))}
                </div>
              </div>
            )}

            <div className="space-y-1.5">
              <label
                htmlFor="mfa-setup-code"
                className="block text-[12px] font-medium text-[var(--ms-text-secondary)]"
              >
                6-digit verification code
              </label>
              <input
                id="mfa-setup-code"
                type="text"
                inputMode="numeric"
                autoComplete="one-time-code"
                required
                value={code}
                onChange={(e) => setCode(e.target.value)}
                placeholder="123456"
                className="h-10 w-full rounded-[var(--ms-radius-md)] border border-[var(--ms-border-default)] bg-[var(--ms-bg-input)] px-3 font-mono text-[15px] tracking-widest text-[var(--ms-text-primary)] focus:border-[var(--ms-primary)] focus:outline-none focus:ring-[3px] focus:ring-[var(--ms-ring-focus)]"
              />
            </div>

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
              {busy ? 'Verifying...' : 'Confirm & activate 2FA'}
            </button>
          </form>
        )}

        <button
          type="button"
          disabled={busy}
          onClick={handleSignOut}
          className="mt-4 w-full text-center text-[12px] text-[var(--ms-text-secondary)] hover:text-[var(--ms-text-primary)] disabled:opacity-60"
        >
          Sign out and use a different account
        </button>
      </div>
    </div>
  );
}
