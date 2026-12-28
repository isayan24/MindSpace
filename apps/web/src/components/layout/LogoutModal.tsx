import { useState, useEffect } from 'react';
import { useNavigate } from '@tanstack/react-router';
import { useQueryClient } from '@tanstack/react-query';
import { AlertTriangle, LogOut, Loader2, HardDrive, ShieldAlert } from 'lucide-react';
import { Dialog } from '../ui/Dialog';
import { signOut, useSession } from '../../lib/auth-client';

interface LogoutModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export function LogoutModal({ isOpen, onClose }: LogoutModalProps) {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { data: session } = useSession();

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [purgeOfflineData, setPurgeOfflineData] = useState(false);
  const [pendingOutboxCount, setPendingOutboxCount] = useState<number>(0);
  const isDesktop = typeof window !== 'undefined' && Boolean(window.mindSpaceDesktop);

  useEffect(() => {
    if (!isOpen) {
      setPurgeOfflineData(false);
      return;
    }

    if (isDesktop && window.mindSpaceDesktop?.db?.outbox) {
      window.mindSpaceDesktop.db.outbox
        .getPendingCount()
        .then((count) => setPendingOutboxCount(count))
        .catch(() => setPendingOutboxCount(0));
    }
  }, [isOpen, isDesktop]);

  const handleSignOut = async () => {
    try {
      setIsSubmitting(true);

      // 1. Notify Electron desktop process if running inside Electron
      if (isDesktop && window.mindSpaceDesktop?.auth) {
        try {
          await window.mindSpaceDesktop.auth.signOut({ purgeData: purgeOfflineData });
        } catch (err) {
          console.warn('[LogoutModal] Error during desktop sign out handshake:', err);
        }
      }

      // 2. Clear frontend React Query state so no stale queries linger
      queryClient.clear();

      // 3. Clear auth cookies and state via Better Auth
      await signOut({
        fetchOptions: {
          onSuccess: () => {
            onClose();
            navigate({ to: '/login' });
          },
          onError: () => {
            // Fallback navigation even if server responds with error
            onClose();
            navigate({ to: '/login' });
          },
        },
      });
    } catch (err) {
      console.error('[LogoutModal] Sign out encountered an error:', err);
      onClose();
      navigate({ to: '/login' });
    } finally {
      setIsSubmitting(false);
    }
  };

  const userEmail = session?.user?.email || 'your account';
  const userName = session?.user?.name || userEmail;

  return (
    <Dialog isOpen={isOpen} onClose={() => !isSubmitting && onClose()} maxWidth="md">
      <div>
        <div className="flex items-center gap-3 mb-4 pb-3 border-b border-[var(--border-subtle)]">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center border border-[#e86a5e]/35 bg-[#e86a5e]/10 text-[#e86a5e]">
            <LogOut className="h-4 w-4" />
          </div>
          <div>
            <h3 className="font-serif text-xl font-normal text-[var(--text-primary)] leading-tight">Sign out of MindSpace</h3>
            <p className="font-mono text-[10px] uppercase tracking-[0.08em] text-[var(--text-muted)] mt-0.5">{userName}</p>
          </div>
        </div>

        {/* Unsynced Changes Warning */}
        {pendingOutboxCount > 0 ? (
          <div className="mb-4 rounded-[var(--theme-radius-card)] border border-[var(--primary-border)] bg-[var(--primary-soft)] p-3.5 text-xs text-[var(--text-primary)] flex items-start gap-3">
            <AlertTriangle className="h-4 w-4 shrink-0 text-[var(--primary)] mt-0.5" />
            <div className="space-y-1">
              <p className="font-mono text-[11px] uppercase tracking-[0.06em] font-medium text-[var(--primary)]">
                {pendingOutboxCount} unsynced {pendingOutboxCount === 1 ? 'change' : 'changes'}
              </p>
              <p className="text-[var(--text-secondary)] leading-relaxed">
                Your offline saves remain stored on this computer and will sync the next time you sign into this account.
              </p>
              {purgeOfflineData && (
                <p className="text-[#e86a5e] font-medium pt-1 flex items-center gap-1.5">
                  <ShieldAlert className="h-3.5 w-3.5" />
                  Warning: Removing offline data will permanently destroy these unsynced changes.
                </p>
              )}
            </div>
          </div>
        ) : (
          <p className="text-sm text-[var(--text-secondary)] mb-4">
            Are you sure you want to sign out? Your saves will remain safe in the cloud.
          </p>
        )}

        {/* Desktop Offline Data Purge Checkbox */}
        {isDesktop && (
          <div className="mb-6 rounded-[var(--theme-radius-card)] border border-[var(--border)] bg-[var(--surface-well)] p-3.5">
            <label className="flex items-start gap-3 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={purgeOfflineData}
                onChange={(e) => setPurgeOfflineData(e.target.checked)}
                className="mt-0.5 h-4 w-4 rounded-badge border-[var(--border)] bg-[var(--surface)] accent-[#e86a5e] cursor-pointer"
              />
              <div className="space-y-0.5">
                <div className="flex items-center gap-1.5 text-xs font-medium text-[var(--text-primary)]">
                  <HardDrive className="h-3.5 w-3.5 text-[var(--text-secondary)]" />
                  <span>Remove offline data from this computer</span>
                </div>
                <p className="text-[11px] text-[var(--text-secondary)] leading-relaxed">
                  Deletes local offline database and cached media for this account on this machine. Recommended when using a shared or public device.
                </p>
              </div>
            </label>
          </div>
        )}

        {/* Action Buttons */}
        <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-[var(--border-subtle)]">
          <button
            type="button"
            onClick={onClose}
            disabled={isSubmitting}
            className="btn-editorial-ghost"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={handleSignOut}
            disabled={isSubmitting}
            className="inline-flex items-center justify-center gap-1.5 px-4 py-2 font-mono text-[11.5px] uppercase tracking-[0.06em] font-medium rounded-[var(--theme-radius-control)] border border-[#e86a5e] bg-[#e86a5e] hover:bg-[#f08075] text-[#0b0b0b] transition-colors cursor-pointer disabled:opacity-50"
          >
            {isSubmitting ? (
              <>
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                <span>Signing out...</span>
              </>
            ) : (
              <span>{purgeOfflineData ? 'Purge & Sign Out' : 'Sign Out'}</span>
            )}
          </button>
        </div>
      </div>
    </Dialog>
  );
}
