import { AlertTriangle } from 'lucide-react';
import { type NodeItem } from '../../../lib/api';
import { Dialog, DialogFooter } from '../../../components/ui/Dialog';
import { useOptimisticDelete } from '../../explorer';

export interface DeleteContainerDialogProps {
  node: NodeItem | null;
  isOpen: boolean;
  onClose: () => void;
  onDeleted?: () => void;
}

export function DeleteContainerDialog({
  node,
  isOpen,
  onClose,
  onDeleted,
}: DeleteContainerDialogProps) {
  const { deleteOptimistic } = useOptimisticDelete();

  if (!node) return null;

  const childCount = node._count?.children ?? 0;
  const resourceCount = node._count?.resources ?? 0;

  const handleDelete = () => {
    // 1. Immediately dismiss modal dialog (0ms)
    onClose();
    // 2. Immediately notify parent (0ms)
    onDeleted?.();
    // 3. Trigger optimistic deletion across caches & start background sync (0ms)
    deleteOptimistic({
      folderIds: [node.id],
    });
  };

  return (
    <Dialog isOpen={isOpen} onClose={onClose} maxWidth="sm">
      <div className="flex items-center gap-3 text-red-500 pb-3 border-b border-[var(--border-subtle)]">
        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-red-500/10">
          <AlertTriangle className="h-5 w-5" />
        </div>
        <div>
          <h2 className="text-sm font-bold text-[var(--text-primary)]">
            Delete Container?
          </h2>
          <p className="text-xs text-[var(--text-secondary)]">
            This action cannot be undone.
          </p>
        </div>
      </div>

      <p className="mt-4 text-xs text-[var(--text-secondary)] leading-relaxed">
        Deleting{' '}
        <span className="font-semibold text-[var(--text-primary)]">
          &quot;{node.name}&quot;
        </span>{' '}
        will permanently delete this container and all{' '}
        {childCount > 0 && <span>{childCount} nested folder(s)</span>}
        {childCount > 0 && resourceCount > 0 && <span> and </span>}
        {resourceCount > 0 && <span>{resourceCount} resource(s)</span>}
        {childCount === 0 && resourceCount === 0 && <span>contents</span>} inside it.
      </p>

      <DialogFooter className="mt-6">
        <button
          type="button"
          onClick={onClose}
          className="rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 py-1.5 text-xs font-medium text-[var(--text-secondary)] hover:bg-[var(--surface-hover)] transition-colors cursor-pointer"
        >
          Cancel
        </button>
        <button
          type="button"
          onClick={handleDelete}
          className="flex items-center gap-1.5 rounded-lg bg-red-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-red-700 transition-colors shadow-xs cursor-pointer"
        >
          <span>Delete Container</span>
        </button>
      </DialogFooter>
    </Dialog>
  );
}
