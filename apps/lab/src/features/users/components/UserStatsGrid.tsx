import { StatCard } from '#/components/data-display';
import { formatBytes } from '#/lib/format';
import type { AdminUserDetail } from '../useUsers';

export function UserStatsGrid({ user }: { user: AdminUserDetail }) {
  return (
    <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
      <StatCard label="Workspaces / Folders" value={`${user.stats.workspaces} / ${user.stats.nodes}`} />
      <StatCard
        label="Resources"
        value={user.stats.resourcesTotal}
        hint={`${user.stats.annotations} highlights · ${user.stats.scratchpads} scratchpads`}
      />
      <StatCard
        label="Storage Used"
        value={formatBytes(user.stats.storageUsedBytes)}
        hint={
          user.storageQuotaBytes
            ? `Quota: ${formatBytes(user.storageQuotaBytes)}`
            : 'Default global quota'
        }
      />
      <StatCard label="Active Sessions" value={user.stats.activeSessions} />
    </div>
  );
}
