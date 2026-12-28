import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  CheckCircle2,
  AlertCircle,
  RefreshCw,
  Shield,
  Laptop,
  Globe,
  LogOut,
  Trash2,
  Link2,
  Loader2,
} from 'lucide-react';
import { usersApi, type UserProfileSession } from '../../../lib/users-api';
import { toastStore } from '../../../components/ui/toast/toastStore';
import { Dialog, DialogHeader, DialogFooter } from '../../../components/ui/Dialog';

function formatDate(iso: string): string {
  try {
    return new Intl.DateTimeFormat(undefined, {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
    }).format(new Date(iso));
  } catch {
    return iso;
  }
}

function formatDateTime(iso: string): string {
  try {
    return new Intl.DateTimeFormat(undefined, {
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    }).format(new Date(iso));
  } catch {
    return iso;
  }
}

function parseUserAgentLabel(ua: string | null): { title: string; isDesktop: boolean } {
  if (!ua) return { title: 'Unknown client', isDesktop: false };
  const isElectron = ua.includes('Electron');
  let browser = 'Browser';
  if (isElectron) browser = 'MindSpace Desktop';
  else if (ua.includes('Edg/')) browser = 'Microsoft Edge';
  else if (ua.includes('Chrome/')) browser = 'Chrome';
  else if (ua.includes('Firefox/')) browser = 'Firefox';
  else if (ua.includes('Safari/')) browser = 'Safari';

  let os = '';
  if (ua.includes('Windows')) os = 'Windows';
  else if (ua.includes('Mac OS X') || ua.includes('Macintosh')) os = 'macOS';
  else if (ua.includes('Linux')) os = 'Linux';

  return {
    title: os ? `${browser} on ${os}` : browser,
    isDesktop: isElectron,
  };
}

function formatProviderName(providerId: string): string {
  if (providerId === 'google') return 'Google';
  if (providerId === 'credential') return 'Email & Password';
  return providerId.charAt(0).toUpperCase() + providerId.slice(1);
}

export function ProfileSettingsPanel() {
  const queryClient = useQueryClient();
  const [revokingId, setRevokingId] = useState<string | null>(null);
  const [isConfirmRevokeAllOpen, setIsConfirmRevokeAllOpen] = useState(false);

  const {
    data: profile,
    isLoading,
    isError,
    error,
    refetch,
  } = useQuery({
    queryKey: ['user', 'profile'],
    queryFn: () => usersApi.getProfile(),
    staleTime: 30_000,
  });

  const revokeOneMutation = useMutation({
    mutationFn: (sessionId: string) => usersApi.revokeSession(sessionId),
    onMutate: (sessionId) => setRevokingId(sessionId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['user', 'profile'] });
      toastStore.addToast({
        type: 'success',
        title: 'Session revoked',
        message: 'That device has been signed out.',
      });
    },
    onError: (err) => {
      toastStore.addToast({
        type: 'error',
        title: 'Could not revoke session',
        message: err instanceof Error ? err.message : 'Please try again.',
      });
    },
    onSettled: () => setRevokingId(null),
  });

  const revokeOthersMutation = useMutation({
    mutationFn: () => usersApi.revokeOtherSessions(),
    onSuccess: (res) => {
      setIsConfirmRevokeAllOpen(false);
      queryClient.invalidateQueries({ queryKey: ['user', 'profile'] });
      toastStore.addToast({
        type: 'success',
        title: 'Other sessions signed out',
        message:
          res.revokedCount === 1
            ? '1 other session was terminated.'
            : `${res.revokedCount} other sessions were terminated.`,
      });
    },
    onError: (err) => {
      toastStore.addToast({
        type: 'error',
        title: 'Failed to revoke sessions',
        message: err instanceof Error ? err.message : 'Please try again.',
      });
    },
  });

  if (isLoading) {
    return (
      <div className="space-y-6" aria-busy="true" aria-label="Loading profile settings">
        <div className="reg-plate p-5 space-y-4">
          <div className="flex items-center gap-4">
            <div className="h-14 w-14 animate-pulse rounded-full bg-[var(--surface-subtle)] border border-[var(--border)]" />
            <div className="space-y-2 flex-1">
              <div className="h-5 w-44 animate-pulse bg-[var(--surface-subtle)]" />
              <div className="h-3.5 w-60 animate-pulse bg-[var(--surface-subtle)]" />
            </div>
          </div>
          <div className="grid grid-cols-3 gap-3 pt-3 border-t border-[var(--border-subtle)]">
            {[0, 1, 2].map((i) => (
              <div key={i} className="h-14 animate-pulse bg-[var(--surface-subtle)] border border-[var(--border-subtle)]" />
            ))}
          </div>
        </div>
        <div className="reg-plate p-5 h-32 animate-pulse bg-[var(--surface)]" />
        <div className="reg-plate p-5 h-44 animate-pulse bg-[var(--surface)]" />
      </div>
    );
  }

  if (isError || !profile) {
    return (
      <div className="reg-plate p-6 space-y-4">
        <div className="flex items-start gap-3">
          <AlertCircle className="h-5 w-5 shrink-0 text-[#e86a5e] mt-0.5" aria-hidden="true" />
          <div className="space-y-1 min-w-0">
            <h2 className="font-serif text-xl font-normal text-[var(--text-primary)]">
              Unable to load profile details
            </h2>
            <p className="text-xs text-[var(--text-secondary)]">
              {error instanceof Error
                ? error.message
                : 'Check your connection to the MindSpace API and try again.'}
            </p>
          </div>
        </div>
        <div>
          <button
            type="button"
            onClick={() => refetch()}
            className="btn-editorial-ghost h-9"
          >
            <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Retry</span>
          </button>
        </div>
      </div>
    );
  }

  const { user, accounts, sessions, stats } = profile;
  const userInitial = user.name ? user.name.charAt(0).toUpperCase() : 'U';
  const otherSessionsCount = sessions.filter((s) => !s.isCurrent).length;

  return (
    <div className="space-y-6">
      {/* 1. Identity Card (Read-Only) */}
      <section aria-labelledby="profile-identity-heading" className="reg-plate overflow-hidden">
        <div className="plate-head">
          <span id="profile-identity-heading">Account Identity</span>
          <span>Read-only</span>
        </div>

        <div className="p-5 space-y-5">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-center gap-4 min-w-0">
              {user.image ? (
                <img
                  src={user.image}
                  alt={user.name || 'Account avatar'}
                  className="h-14 w-14 shrink-0 rounded-full border border-[var(--border)] object-cover"
                />
              ) : (
                <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-full border border-[var(--border)] bg-[var(--surface-subtle)] font-serif text-2xl text-[var(--text-primary)]">
                  {userInitial}
                </div>
              )}

              <div className="min-w-0 space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="truncate font-serif text-2xl font-normal leading-tight text-[var(--text-primary)]">
                    {user.name || 'MindSpace User'}
                  </h2>
                  {user.emailVerified && (
                    <span className="inline-flex items-center gap-1 rounded-[var(--theme-radius-pill)] border border-[var(--primary-border)] bg-[var(--primary-soft)] px-2 py-0.5 font-mono text-[10px] uppercase tracking-[0.06em] text-[var(--primary)]">
                      <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
                      <span>Verified</span>
                    </span>
                  )}
                </div>
                <p className="truncate text-xs text-[var(--text-secondary)]">{user.email}</p>
              </div>
            </div>

            <div className="shrink-0 text-left sm:text-right">
              <div className="font-mono text-[10px] uppercase tracking-[0.12em] text-[var(--text-muted)]">
                Member Since
              </div>
              <div className="mt-0.5 font-mono text-xs text-[var(--text-primary)] tabular-nums">
                {formatDate(user.createdAt)}
              </div>
            </div>
          </div>

          {/* Real Knowledge Summary */}
          <div className="grid grid-cols-1 gap-3 border-t border-[var(--border-subtle)] pt-4 sm:grid-cols-3">
            <div className="rounded-[var(--theme-radius-control)] border border-[var(--border-subtle)] bg-[var(--surface-well)] px-3.5 py-2.5 min-w-0">
              <div className="font-mono text-[10px] uppercase tracking-[0.12em] text-[var(--text-muted)]">
                Workspaces
              </div>
              <div className="mt-1 font-serif text-2xl leading-none text-[var(--text-primary)] tabular-nums">
                {stats.workspaces}
              </div>
            </div>
            <div className="rounded-[var(--theme-radius-control)] border border-[var(--border-subtle)] bg-[var(--surface-well)] px-3.5 py-2.5 min-w-0">
              <div className="font-mono text-[10px] uppercase tracking-[0.12em] text-[var(--text-muted)]">
                Containers
              </div>
              <div className="mt-1 font-serif text-2xl leading-none text-[var(--text-primary)] tabular-nums">
                {stats.containers}
              </div>
            </div>
            <div className="rounded-[var(--theme-radius-control)] border border-[var(--border-subtle)] bg-[var(--surface-well)] px-3.5 py-2.5 min-w-0">
              <div className="font-mono text-[10px] uppercase tracking-[0.12em] text-[var(--text-muted)]">
                Resources
              </div>
              <div className="mt-1 font-serif text-2xl leading-none text-[var(--text-primary)] tabular-nums">
                {stats.resources}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 2. Connected Providers */}
      <section aria-labelledby="connected-accounts-heading" className="reg-plate overflow-hidden">
        <div className="plate-head">
          <span id="connected-accounts-heading">Connected Accounts</span>
          <span>{accounts.length} linked</span>
        </div>

        <div className="divide-y divide-[var(--border-subtle)]">
          {accounts.length === 0 ? (
            <div className="p-5 text-xs text-[var(--text-muted)]">
              No external sign-in providers linked to this account.
            </div>
          ) : (
            accounts.map((acc) => (
              <div
                key={acc.id}
                className="flex items-center justify-between gap-4 px-5 py-3.5 text-xs"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-[var(--theme-radius-control)] border border-[var(--border)] bg-[var(--surface-well)] text-[var(--primary)]">
                    <Link2 className="h-3.5 w-3.5" aria-hidden="true" />
                  </div>
                  <div className="min-w-0">
                    <div className="font-medium text-[var(--text-primary)]">
                      {formatProviderName(acc.providerId)}
                    </div>
                    <div className="truncate font-mono text-[10.5px] text-[var(--text-muted)]">
                      Connected {formatDate(acc.createdAt)}
                    </div>
                  </div>
                </div>
                <span className="shrink-0 rounded-[var(--theme-radius-pill)] border border-[var(--border)] bg-[var(--surface-well)] px-2.5 py-1 font-mono text-[10px] uppercase tracking-[0.08em] text-[var(--text-secondary)]">
                  Active
                </span>
              </div>
            ))
          )}
        </div>
      </section>

      {/* 3. Active Sessions */}
      <section aria-labelledby="active-sessions-heading" className="reg-plate overflow-hidden">
        <div className="plate-head">
          <div className="flex items-center gap-2">
            <Shield className="h-3.5 w-3.5 text-[var(--primary)]" aria-hidden="true" />
            <span id="active-sessions-heading">Active Sessions</span>
          </div>
          {otherSessionsCount > 0 && (
            <button
              type="button"
              onClick={() => setIsConfirmRevokeAllOpen(true)}
              className="font-mono text-[10px] uppercase tracking-[0.08em] text-[#e86a5e] hover:underline cursor-pointer"
            >
              Sign out other devices ({otherSessionsCount})
            </button>
          )}
        </div>

        <div className="divide-y divide-[var(--border-subtle)]">
          {sessions.length === 0 ? (
            <div className="p-5 text-xs text-[var(--text-muted)]">
              No active sessions found.
            </div>
          ) : (
            sessions.map((s: UserProfileSession) => {
              const device = parseUserAgentLabel(s.userAgent);
              const isRevokingThis = revokingId === s.id;
              return (
                <div
                  key={s.id}
                  className="flex flex-col gap-3 px-5 py-3.5 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="flex items-start gap-3 min-w-0">
                    <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-[var(--theme-radius-control)] border border-[var(--border)] bg-[var(--surface-well)] text-[var(--text-secondary)]">
                      {device.isDesktop ? (
                        <Laptop className="h-3.5 w-3.5" aria-hidden="true" />
                      ) : (
                        <Globe className="h-3.5 w-3.5" aria-hidden="true" />
                      )}
                    </div>
                    <div className="min-w-0 space-y-0.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-xs font-medium text-[var(--text-primary)]">
                          {device.title}
                        </span>
                        {s.isCurrent && (
                          <span className="rounded-[var(--theme-radius-pill)] border border-[var(--primary-border)] bg-[var(--primary-soft)] px-2 py-0.5 font-mono text-[9.5px] uppercase tracking-[0.08em] text-[var(--primary)]">
                            This device
                          </span>
                        )}
                      </div>
                      <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 font-mono text-[10.5px] text-[var(--text-muted)] tabular-nums">
                        <span>{s.ipAddress || 'IP unavailable'}</span>
                        <span>Active {formatDateTime(s.updatedAt)}</span>
                        <span>Expires {formatDate(s.expiresAt)}</span>
                      </div>
                    </div>
                  </div>

                  {!s.isCurrent && (
                    <button
                      type="button"
                      disabled={isRevokingThis || revokeOneMutation.isPending}
                      onClick={() => revokeOneMutation.mutate(s.id)}
                      className="inline-flex h-8 shrink-0 items-center gap-1.5 self-start sm:self-center rounded-[var(--theme-radius-control)] border border-[var(--border)] px-3 font-mono text-[10px] uppercase tracking-[0.08em] text-[var(--text-secondary)] hover:border-[#e86a5e]/50 hover:text-[#e86a5e] transition-colors cursor-pointer disabled:opacity-50"
                    >
                      {isRevokingThis ? (
                        <Loader2 className="h-3 w-3 animate-spin" aria-hidden="true" />
                      ) : (
                        <Trash2 className="h-3 w-3" aria-hidden="true" />
                      )}
                      <span>Revoke</span>
                    </button>
                  )}
                </div>
              );
            })
          )}
        </div>
      </section>

      {/* Confirmation Dialog for Revoking All Other Sessions */}
      <Dialog
        isOpen={isConfirmRevokeAllOpen}
        onClose={() => !revokeOthersMutation.isPending && setIsConfirmRevokeAllOpen(false)}
        maxWidth="sm"
      >
        <DialogHeader
          icon={<LogOut className="h-4 w-4 text-[#e86a5e]" aria-hidden="true" />}
          title="Sign out other devices"
          subtitle="Security confirmation"
          onClose={() => !revokeOthersMutation.isPending && setIsConfirmRevokeAllOpen(false)}
        />
        <p className="mt-4 text-xs leading-relaxed text-[var(--text-secondary)]">
          This will terminate {otherSessionsCount} other active{' '}
          {otherSessionsCount === 1 ? 'session' : 'sessions'}. Your current session on this device
          will remain signed in.
        </p>
        <DialogFooter className="mt-5">
          <button
            type="button"
            disabled={revokeOthersMutation.isPending}
            onClick={() => setIsConfirmRevokeAllOpen(false)}
            className="btn-editorial-ghost h-8"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={revokeOthersMutation.isPending}
            onClick={() => revokeOthersMutation.mutate()}
            className="inline-flex h-8 items-center justify-center gap-1.5 rounded-[var(--theme-radius-control)] border border-[#e86a5e] bg-[#e86a5e] px-3.5 font-mono text-[11px] uppercase tracking-[0.06em] font-medium text-[#0b0b0b] hover:bg-[#f08075] transition-colors cursor-pointer disabled:opacity-50"
          >
            {revokeOthersMutation.isPending ? (
              <>
                <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                <span>Revoking...</span>
              </>
            ) : (
              <span>Sign out others</span>
            )}
          </button>
        </DialogFooter>
      </Dialog>
    </div>
  );
}
