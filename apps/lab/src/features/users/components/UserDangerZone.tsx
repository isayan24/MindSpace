import { Ban, CheckCircle2, LogOut } from 'lucide-react';
import { PermissionGate } from '#/components/guards';
import { Button, Card } from '#/components/ui';

export function UserDangerZone({
  banned,
  onForceLogoutAll,
  onBan,
  onUnban,
}: {
  banned: boolean;
  onForceLogoutAll: () => void;
  onBan: () => void;
  onUnban: () => void;
}) {
  return (
    <Card className="space-y-3 border-[var(--ms-danger)]/35 bg-[var(--ms-danger-bg)]/40">
      <h2 className="text-[15px] font-semibold text-[var(--ms-danger-text)]">Danger Zone</h2>
      <div className="flex flex-wrap items-center gap-3">
        <PermissionGate permission="admin:sessions:revoke">
          <Button variant="dangerOutline" onClick={onForceLogoutAll}>
            <LogOut className="h-4 w-4" />
            Force logout all devices
          </Button>
        </PermissionGate>

        <PermissionGate permission="admin:users:ban">
          {banned ? (
            <Button variant="success" onClick={onUnban}>
              <CheckCircle2 className="h-4 w-4" />
              Unban user
            </Button>
          ) : (
            <Button variant="danger" onClick={onBan}>
              <Ban className="h-4 w-4" />
              Ban user
            </Button>
          )}
        </PermissionGate>
      </div>
    </Card>
  );
}
