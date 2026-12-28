import { useEffect, useState, type ReactNode } from 'react';
import { useNavigate } from '@tanstack/react-router';
import { useQueryClient } from '@tanstack/react-query';
import { ShieldOff } from 'lucide-react';
import { ADMIN_ERROR_CODES } from '@mindspace/shared';
import { adminAuthClient } from '#/lib/auth-client';
import { clearActiveAdminQueryClient } from '#/lib/query-client';
import { parseApiError, useAdminSession } from '#/features/auth/useAdminSession';

export async function signOutAdmin() {
  const result = await adminAuthClient.signOut();
  if (result.error) {
    throw new Error(result.error.message || 'Failed to sign out');
  }
  clearActiveAdminQueryClient();
}

export function AdminAuthGuard({ children }: { children: ReactNode }) {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { data, isLoading, error } = useAdminSession();
  const [resolvedError, setResolvedError] = useState<{ code: string; message: string } | null>(null);
  const [resolvingError, setResolvingError] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  const [signOutError, setSignOutError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    if (!error) {
      setResolvedError(null);
      setResolvingError(false);
      return;
    }
    setResolvingError(true);
    parseApiError(error).then((parsed) => {
      if (!active) return;
      setResolvingError(false);
      if (
        parsed.status === 401 ||
        parsed.code === 'UNAUTHORIZED' ||
        parsed.code === ADMIN_ERROR_CODES.SESSION_REVOKED
      ) {
        // api.ts already handles clearing cache & redirecting on 401; only soft-navigate if needed
        void queryClient.cancelQueries();
        queryClient.clear();
        navigate({ to: '/login' });
        return;
      }
      setResolvedError(parsed);
    });
    return () => {
      active = false;
    };
  }, [error, navigate, queryClient]);

  useEffect(() => {
    if (!data?.data) return;
    if (data.data.mfaRequired && !data.data.user.twoFactorEnabled) {
      navigate({ to: '/mfa-setup' });
    }
  }, [data, navigate]);

  const isAuthDenial =
    resolvedError?.code === ADMIN_ERROR_CODES.ACCOUNT_BANNED ||
    resolvedError?.code === ADMIN_ERROR_CODES.ADMIN_FORBIDDEN;

  if (isLoading || (error && !data?.data && resolvingError)) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[var(--ms-bg-canvas)] text-[13px] text-[var(--ms-text-secondary)]">
        Verifying operator session...
      </div>
    );
  }

  // Only replace the shell when there is no cached session OR the server explicitly denied access
  if (resolvedError && (!data?.data || isAuthDenial)) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[var(--ms-bg-canvas)] px-4">
        <div className="w-full max-w-[420px] rounded-[var(--ms-radius-xl)] border border-[var(--ms-danger)]/35 bg-[var(--ms-bg-surface)] p-6 text-center">
          <div className="mx-auto mb-3 flex h-10 w-10 items-center justify-center rounded-[var(--ms-radius-md)] bg-[var(--ms-danger-bg)] text-[var(--ms-danger-text)]">
            <ShieldOff className="h-5 w-5" />
          </div>
          <h1 className="text-[16px] font-semibold text-[var(--ms-text-primary)]">
            {resolvedError.code === ADMIN_ERROR_CODES.ACCOUNT_BANNED
              ? 'Account Suspended'
              : 'Access Denied'}
          </h1>
          <p className="mt-1.5 text-[13px] text-[var(--ms-text-secondary)]">
            {resolvedError.message}
          </p>
          {signOutError && (
            <p className="mt-2 text-[12px] text-[var(--ms-danger-text)]">{signOutError}</p>
          )}
          <button
            type="button"
            disabled={signingOut}
            onClick={async () => {
              if (signingOut) return;
              setSignOutError(null);
              setSigningOut(true);
              try {
                await signOutAdmin();
                await navigate({ to: '/login' });
              } catch (err) {
                setSignOutError(err instanceof Error ? err.message : 'Failed to sign out.');
              } finally {
                setSigningOut(false);
              }
            }}
            className="mt-5 h-9 rounded-[var(--ms-radius-md)] border border-[var(--ms-border-default)] bg-[var(--ms-bg-elevated)] px-4 text-[13px] font-medium text-[var(--ms-text-primary)] hover:bg-[var(--ms-bg-hover)] disabled:opacity-50"
          >
            {signingOut ? 'Signing out...' : 'Sign out'}
          </button>
        </div>
      </div>
    );
  }

  if (!data?.data || (data.data.mfaRequired && !data.data.user.twoFactorEnabled)) {
    return null;
  }

  return <>{children}</>;
}
