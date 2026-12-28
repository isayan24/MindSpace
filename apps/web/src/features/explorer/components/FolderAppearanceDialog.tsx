import { Dialog, DialogHeader, DialogFooter } from '../../../components/ui/Dialog';
import { ContainerIconBox } from './ContainerIcon';
import { FolderAppearancePicker } from './FolderAppearancePicker';
import { useContainerAppearance } from '../hooks/useContainerAppearance';
import type { FolderColorId, FolderIconId } from '@mindspace/shared';

export interface CustomizeContainerTarget {
  kind: 'workspace' | 'node';
  id: string;
  name: string;
  workspaceId?: string;
  icon?: FolderIconId | string | null;
  color?: FolderColorId | string | null;
}

interface FolderAppearanceDialogProps {
  target: CustomizeContainerTarget | null;
  onClose: () => void;
  onUpdated?: (next: { icon?: FolderIconId | null; color?: FolderColorId | null }) => void;
}

export function FolderAppearanceDialog({
  target,
  onClose,
  onUpdated,
}: FolderAppearanceDialogProps) {
  const mutation = useContainerAppearance();

  if (!target) return null;

  const handleChange = (next: { icon?: FolderIconId | null; color?: FolderColorId | null }) => {
    onUpdated?.(next);
    mutation.mutate({
      kind: target.kind,
      id: target.id,
      workspaceId: target.workspaceId,
      ...next,
    });
  };

  return (
    <Dialog isOpen={!!target} onClose={onClose} maxWidth="sm">
      <DialogHeader
        icon={<ContainerIconBox icon={target.icon} color={target.color} size="sm" />}
        title={`Customize ${target.name}`}
        onClose={onClose}
      />

      <div className="mt-4 flex justify-center">
        <FolderAppearancePicker
          icon={target.icon}
          color={target.color}
          onChange={handleChange}
          className="w-full border-0 bg-transparent p-0 shadow-none"
        />
      </div>

      <DialogFooter>
        <button type="button" onClick={onClose} className="btn-editorial py-1.5 px-3">
          Done
        </button>
      </DialogFooter>
    </Dialog>
  );
}
