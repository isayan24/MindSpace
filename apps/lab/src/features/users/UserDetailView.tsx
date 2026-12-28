import { useState } from 'react';
import { Link } from '@tanstack/react-router';
import { ArrowLeft } from 'lucide-react';
import { ADMIN_ERROR_CODES, type AdminRole, type UserRestriction } from '@mindspace/shared';
import { ReasonConfirmDialog } from '#/components/dialogs';
import { useStepUpOpen } from '#/stores/stepUpStore';
import { parseApiError } from '#/features/auth/useAdminSession';
import { useRevokeAllUserSessions } from '#/features/sessions/useSessions';
import { stepUpStore } from '#/stores/stepUpStore';
import {
  useAdminUserDetail,
  useBanUser,
  useUnbanUser,
  useUpdateQuotas,
  useUpdateRestrictions,
  useUpdateRole,
} from './useUsers';
import { UserHeaderCard } from './components/UserHeaderCard';
import { UserStatsGrid } from './components/UserStatsGrid';
import { UserRestrictionsCard } from './components/UserRestrictionsCard';
import { UserQuotasCard } from './components/UserQuotasCard';
import { UserRoleCard } from './components/UserRoleCard';
import { UserDangerZone } from './components/UserDangerZone';

type PendingAction =
  | { type: 'ban' }
  | { type: 'unban' }
  | { type: 'logout_all' }
  | { type: 'restrictions'; restrictions: UserRestriction[] }
  | { type: 'role'; role: AdminRole }
  | { type: 'quotas'; storageQuotaBytes?: number | null; workspaceLimit?: number | null }
  | null;

export function UserDetailView({ userId }: { userId: string }) {
  const { data, isLoading, error } = useAdminUserDetail(userId);
  const user = data?.data;

  const banMutation = useBanUser(userId);
  const unbanMutation = useUnbanUser(userId);
  const restrictMutation = useUpdateRestrictions(userId);
  const quotaMutation = useUpdateQuotas(userId);
  const roleMutation = useUpdateRole(userId);
  const revokeAllMutation = useRevokeAllUserSessions();

  const [pending, setPending] = useState<PendingAction>(null);
  const [dialogError, setDialogError] = useState<string | null>(null);
  const isStepUpOpen = useStepUpOpen();

  if (isLoading) {
    return <div className="py-12 text-center text-[13px] text-[var(--ms-text-muted)]">Loading user profile...</div>;
  }
  if (error || !user) {
    return (
      <div className="rounded-[var(--ms-radius-lg)] border border-[var(--ms-danger)]/35 bg-[var(--ms-danger-bg)] p-6 text-[13px] text-[var(--ms-danger-text)]">
        Failed to load user details.
      </div>
    );
  }

  const openAction = (action: PendingAction) => {
    setDialogError(null);
    setPending(action);
  };

  async function runPendingAction(reason: string): Promise<void> {
    if (!pending) return;
    if (pending.type === 'ban') await banMutation.mutateAsync({ reason });
    else if (pending.type === 'unban') await unbanMutation.mutateAsync({ reason });
    else if (pending.type === 'logout_all') await revokeAllMutation.mutateAsync({ userId, reason });
    else if (pending.type === 'restrictions') await restrictMutation.mutateAsync({ restrictions: pending.restrictions, reason });
    else if (pending.type === 'role') await roleMutation.mutateAsync({ role: pending.role, reason });
    else if (pending.type === 'quotas') {
      await quotaMutation.mutateAsync({
        storageQuotaBytes: pending.storageQuotaBytes,
        workspaceLimit: pending.workspaceLimit,
        reason,
      });
    }
  }

  async function executePending(reason: string): Promise<boolean> {
    if (!pending) return false;
    setDialogError(null);
    try {
      await runPendingAction(reason);
      setPending(null);
      return true;
    } catch (err) {
      const parsed = await parseApiError(err);
      if (parsed.code === ADMIN_ERROR_CODES.STEP_UP_REQUIRED) {
        const verified = await stepUpStore.requestVerification();
        if (verified) {
          try {
            await runPendingAction(reason);
            setPending(null);
            return true;
          } catch (retryErr) {
            setDialogError((await parseApiError(retryErr)).message);
            return false;
          }
        }
        return false;
      }
      setDialogError(parsed.message);
      return false;
    }
  }

  const isBusy =
    banMutation.isPending || unbanMutation.isPending || restrictMutation.isPending ||
    quotaMutation.isPending || roleMutation.isPending || revokeAllMutation.isPending;

  return (
    <div className="space-y-6">
      <Link
        to="/users"
        search={{ page: 1 }}
        className="inline-flex items-center gap-1.5 text-[12px] font-medium text-[var(--ms-text-secondary)] hover:text-[var(--ms-text-primary)]"
      >
        <ArrowLeft className="h-3.5 w-3.5" />
        Back to Users
      </Link>

      <UserHeaderCard user={user} />
      <UserStatsGrid user={user} />

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <UserRestrictionsCard
          key={`restrictions-${user.id}`}
          current={user.restrictions}
          onSave={(restrictions) => openAction({ type: 'restrictions', restrictions })}
        />
        <div className="space-y-4">
          <UserQuotasCard
            key={`quotas-${user.id}`}
            currentStorageQuotaBytes={user.storageQuotaBytes}
            currentWorkspaceLimit={user.workspaceLimit}
            onSave={(quotas) => openAction({ type: 'quotas', ...quotas })}
          />
          <UserRoleCard
            key={`role-${user.id}`}
            currentRole={user.role}
            onSave={(role) => openAction({ type: 'role', role })}
          />
        </div>
      </div>

      <UserDangerZone
        banned={
          user.banned && (!user.banExpires || new Date(user.banExpires).getTime() > Date.now())
        }
        onForceLogoutAll={() => openAction({ type: 'logout_all' })}
        onBan={() => openAction({ type: 'ban' })}
        onUnban={() => openAction({ type: 'unban' })}
      />

      <ReasonConfirmDialog
        open={Boolean(pending)}
        title={
          pending?.type === 'ban' ? `Ban ${user.name}?`
            : pending?.type === 'unban' ? `Unban ${user.name}?`
              : pending?.type === 'logout_all' ? `Force logout ${user.name}?`
                : pending?.type === 'role' ? `Change role to ${pending.role}?`
                  : pending?.type === 'quotas' ? 'Update user quotas?'
                    : 'Update user restrictions?'
        }
        description={
          pending?.type === 'ban'
            ? 'This immediately blocks access and revokes every active session on web and desktop.'
            : pending?.type === 'logout_all'
              ? 'All active sessions for this user will be immediately revoked.'
              : 'This action will be recorded in the immutable admin audit log.'
        }
        confirmLabel={pending?.type === 'ban' ? 'Ban account' : 'Confirm'}
        tone={pending?.type === 'ban' || pending?.type === 'logout_all' ? 'danger' : 'primary'}
        requireMatch={pending?.type === 'ban' ? user.email : undefined}
        isPending={isBusy || isStepUpOpen}
        error={dialogError}
        onClose={() => {
          if (!isBusy && !isStepUpOpen) setPending(null);
        }}
        onConfirm={executePending}
      />
    </div>
  );
}
