import { useState } from 'react';
import { ADMIN_ROLES, type AdminRole } from '@mindspace/shared';
import { PermissionGate } from '#/components/guards';
import { Button, Card, Select } from '#/components/ui';

export function UserRoleCard({
  currentRole,
  onSave,
}: {
  currentRole: AdminRole;
  onSave: (role: AdminRole) => void;
}) {
  const [draft, setDraft] = useState<AdminRole | null>(null);
  const selected = draft ?? currentRole;

  return (
    <PermissionGate permission="admin:users:role">
      <Card className="space-y-3">
        <h2 className="text-[15px] font-semibold text-[var(--ms-text-primary)]">Role Assignment</h2>
        <div className="flex items-center gap-3">
          <Select
            value={selected}
            onChange={(e) => setDraft(e.target.value as AdminRole)}
            className="flex-1"
          >
            {ADMIN_ROLES.map((r) => (
              <option key={r} value={r}>
                {r}
              </option>
            ))}
          </Select>
          <Button
            variant="primary"
            disabled={selected === currentRole}
            onClick={() => onSave(selected)}
          >
            Change role
          </Button>
        </div>
      </Card>
    </PermissionGate>
  );
}
