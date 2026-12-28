import { useState } from 'react';
import { USER_RESTRICTIONS, type UserRestriction } from '@mindspace/shared';
import { PermissionGate } from '#/components/guards';
import { Button, Card } from '#/components/ui';

export function UserRestrictionsCard({
  current,
  onSave,
}: {
  current: UserRestriction[];
  onSave: (restrictions: UserRestriction[]) => void;
}) {
  const [draft, setDraft] = useState<UserRestriction[] | null>(null);
  const active = draft ?? current;
  const currentSet = new Set(current);
  const isDirty =
    active.length !== currentSet.size || active.some((flag) => !currentSet.has(flag));

  function toggle(flag: UserRestriction) {
    const next = new Set(active);
    if (next.has(flag)) next.delete(flag);
    else next.add(flag);
    setDraft(Array.from(next));
  }

  return (
    <PermissionGate permission="admin:users:restrict">
      <Card className="space-y-4">
        <div>
          <h2 className="text-[15px] font-semibold text-[var(--ms-text-primary)]">Restrictions</h2>
          <p className="text-[12px] text-[var(--ms-text-muted)]">
            Soft-restrict capabilities without banning the account.
          </p>
        </div>
        <div className="grid grid-cols-2 gap-2">
          {USER_RESTRICTIONS.map((flag) => (
            <label
              key={flag}
              className="flex items-center gap-2 rounded-[var(--ms-radius-md)] border border-[var(--ms-border-default)] bg-[var(--ms-bg-elevated)]/60 px-3 py-2 text-[12px] font-medium cursor-pointer"
            >
              <input
                type="checkbox"
                checked={active.includes(flag)}
                onChange={() => toggle(flag)}
                className="accent-[#6C47FF]"
              />
              {flag}
            </label>
          ))}
        </div>
        <Button variant="primary" disabled={!isDirty} onClick={() => onSave(active)}>
          Save restrictions
        </Button>
      </Card>
    </PermissionGate>
  );
}
