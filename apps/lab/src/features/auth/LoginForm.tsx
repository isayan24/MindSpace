import { useState, type FormEvent } from 'react';
import { useNavigate } from '@tanstack/react-router';
import { useQueryClient } from '@tanstack/react-query';
import { Lock, ShieldCheck } from 'lucide-react';
import { adminAuthClient } from '#/lib/auth-client';

/**
 * Operator sign-in form: Email or Username + Password ONLY (no Google OAuth, no public sign-up).
 */
export function LoginForm() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setError(null);

    const trimmed = identifier.trim();
    if (!trimmed || !password) {
      setError('Enter your email or username and password.');
      return;
    }

    setSubmitting(true);
    try {
      const result = trimmed.includes('@')
        ? await adminAuthClient.signIn.email({ email: trimmed, password })
        : await adminAuthClient.signIn.username({ username: trimmed, password });

      if (result.error) {
        setError(result.error.message || 'Invalid credentials.');
        return;
      }

      if ((result.data as { twoFactorRedirect?: boolean } | null)?.twoFactorRedirect) {
        await navigate({ to: '/mfa-verify' });
        return;
      }

      // Clear any previous operator's cached PII/data before entering the new session
      await queryClient.cancelQueries();
      queryClient.clear();
      await navigate({ to: '/' });
    } catch {
      setError('Unable to sign in right now. Please try again.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="min-h-screen flex items-center justify-center bg-[var(--ms-bg-canvas)] px-4">
      <div className="w-full max-w-[400px] rounded-[var(--ms-radius-xl)] border border-[var(--ms-border-default)] bg-[var(--ms-bg-surface)] p-6 shadow-[var(--ms-shadow-lg)]">
        <div className="mb-6 flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-[var(--ms-radius-md)] bg-[var(--ms-primary-subtle)] text-[var(--ms-primary)] border border-[var(--ms-border-default)]">
            <ShieldCheck className="h-5 w-5" />
          </div>
          <div>
            <h1 className="text-[18px] font-semibold tracking-[-0.01em] text-[var(--ms-text-primary)]">
              MindSpace Admin
            </h1>
            <p className="text-[13px] text-[var(--ms-text-secondary)]">
              Authorized operator access only
            </p>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-1.5">
            <label
              htmlFor="admin-identifier"
              className="block text-[12px] font-medium text-[var(--ms-text-secondary)]"
            >
              Email or username
            </label>
            <input
              id="admin-identifier"
              name="identifier"
              type="text"
              autoComplete="username"
              required
              value={identifier}
              onChange={(e) => setIdentifier(e.target.value)}
              placeholder="operator@mindspace.app or handle"
              className="h-10 w-full rounded-[var(--ms-radius-md)] border border-[var(--ms-border-default)] bg-[var(--ms-bg-input)] px-3 text-[14px] text-[var(--ms-text-primary)] placeholder:text-[var(--ms-text-muted)] focus:border-[var(--ms-primary)] focus:outline-none focus:ring-[3px] focus:ring-[var(--ms-ring-focus)]"
            />
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="admin-password"
              className="block text-[12px] font-medium text-[var(--ms-text-secondary)]"
            >
              Password
            </label>
            <input
              id="admin-password"
              name="password"
              type="password"
              autoComplete="current-password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••••••••"
              className="h-10 w-full rounded-[var(--ms-radius-md)] border border-[var(--ms-border-default)] bg-[var(--ms-bg-input)] px-3 text-[14px] text-[var(--ms-text-primary)] placeholder:text-[var(--ms-text-muted)] focus:border-[var(--ms-primary)] focus:outline-none focus:ring-[3px] focus:ring-[var(--ms-ring-focus)]"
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
            disabled={submitting}
            className="h-10 w-full inline-flex items-center justify-center gap-2 rounded-[var(--ms-radius-md)] bg-[var(--ms-primary)] text-[14px] font-medium text-[var(--ms-primary-foreground)] transition-colors hover:bg-[var(--ms-primary-hover)] active:bg-[var(--ms-primary-active)] disabled:opacity-60"
          >
            <Lock className="h-4 w-4" />
            {submitting ? 'Signing in...' : 'Sign in'}
          </button>
        </form>

        <p className="mt-5 text-center text-[12px] text-[var(--ms-text-muted)]">
          Public registration and third-party SSO are disabled on this console.
        </p>
      </div>
    </div>
  );
}
