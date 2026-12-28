import { StatusBadge } from '#/components/data-display';
import { Card } from '#/components/ui';
import type { AdminUserDetail } from '../useUsers';

export function UserHeaderCard({ user }: { user: AdminUserDetail }) {
  const isActivelyBanned =
    user.banned && (!user.banExpires || new Date(user.banExpires).getTime() > Date.now());
  const banExpiryText = user.banExpires ? new Date(user.banExpires).toLocaleString() : null;

  return (
    <Card>
      <div className="flex flex-wrap items-center gap-2.5">
        <h1 className="text-[22px] font-semibold tracking-[-0.02em] text-[var(--ms-text-primary)]">
          {user.name}
        </h1>
        <StatusBadge tone={user.role === 'user' ? 'neutral' : 'primary'}>{user.role}</StatusBadge>
        {isActivelyBanned ? (
          <StatusBadge tone="danger">
            {banExpiryText ? `Banned until ${banExpiryText}` : 'Banned'}
          </StatusBadge>
        ) : user.restrictions.length > 0 ? (
          <StatusBadge tone="warning">Restricted</StatusBadge>
        ) : (
          <StatusBadge tone="success">Active</StatusBadge>
        )}
        {user.twoFactorEnabled && <StatusBadge tone="info">MFA Enabled</StatusBadge>}
      </div>
      <p className="mt-1 text-[13px] text-[var(--ms-text-secondary)]">
        {user.email}
        {user.username ? ` · @${user.username}` : ''}
      </p>
      <p className="mt-1 font-mono text-[11px] text-[var(--ms-text-muted)]">ID: {user.id}</p>
      {isActivelyBanned && user.banReason && (
        <p className="mt-2 rounded-[var(--ms-radius-md)] border border-[var(--ms-danger)]/30 bg-[var(--ms-danger-bg)] px-3 py-1.5 text-[12px] text-[var(--ms-danger-text)]">
          Ban reason: {user.banReason}
        </p>
      )}
    </Card>
  );
}
