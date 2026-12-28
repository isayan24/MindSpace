import { useEffect, useRef, useCallback } from 'react';
import { Trash2 } from 'lucide-react';
import { type ResourceItem } from '../../../../lib/api';
import { Dialog, DialogHeader, DialogFooter } from '../../../../components/ui/Dialog';
import { useOptimisticDelete } from '../../../explorer';

export interface DeleteResourceDialogProps {
  resource: ResourceItem | null;
  isOpen: boolean;
  onClose: () => void;
  onSuccess?: () => void;
}

export function DeleteResourceDialog({
  resource,
  isOpen,
  onClose,
  onSuccess,
}: DeleteResourceDialogProps) {
  const { deleteOptimistic } = useOptimisticDelete();
  const deleteButtonRef = useRef<HTMLButtonElement | null>(null);

  const handleDelete = useCallback(() => {
    if (!resource) return;
    // 1. Immediately dismiss modal dialog (0ms)
    onClose();
    // 2. Immediately notify parent (0ms)
    onSuccess?.();
    // 3. Trigger optimistic deletion across caches & start background sync (0ms)
    deleteOptimistic({
      resourceIds: [resource.id],
    });
  }, [resource, onClose, onSuccess, deleteOptimistic]);

  useEffect(() => {
    if (!isOpen || !resource) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Enter' || e.metaKey || e.ctrlKey || e.altKey || e.shiftKey) return;
      const activeEl = document.activeElement as HTMLElement | null;
      if (activeEl && activeEl.tagName === 'BUTTON' && activeEl !== deleteButtonRef.current) {
        return;
      }
      e.preventDefault();
      handleDelete();
    };

    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, resource, handleDelete]);

  if (!resource) return null;

  return (
    <Dialog isOpen={isOpen} onClose={onClose} maxWidth="md">
      <DialogHeader
        icon={
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-rose-500/10 text-rose-600 dark:text-rose-400">
            <Trash2 className="h-5 w-5" />
          </div>
        }
        title="Delete Resource"
        subtitle="This action cannot be undone"
        onClose={onClose}
      />

      <p className="mt-4 text-xs text-[var(--text-secondary)] leading-relaxed">
        Are you sure you want to delete <strong className="text-[var(--text-primary)]">{resource.title}</strong>?
      </p>

      <DialogFooter>
        <button
          type="button"
          onClick={onClose}
          className="rounded-xl px-4 py-2 text-xs font-medium text-[var(--text-secondary)] hover:bg-[var(--surface-hover)] transition-colors cursor-pointer"
        >
          Cancel
        </button>
        <button
          ref={deleteButtonRef}
          type="button"
          onClick={handleDelete}
          className="flex items-center gap-2 rounded-xl bg-rose-600 px-4 py-2 text-xs font-semibold text-white hover:bg-rose-700 active:scale-[0.99] transition-all shadow-xs cursor-pointer"
        >
          <span>Delete Permanently</span>
        </button>
      </DialogFooter>
    </Dialog>
  );
}
