import { useEffect, useRef, useCallback } from 'react';
import { Trash2, AlertTriangle } from 'lucide-react';
import { Dialog, DialogHeader, DialogFooter } from '../../../../components/ui/Dialog';
import { useOptimisticDelete } from '../../hooks/useOptimisticDelete';

export interface BatchDeleteDialogProps {
  isOpen: boolean;
  onClose: () => void;
  resourceIds: string[];
  folderIds: string[];
  sampleNames?: string[];
  onSuccess?: () => void;
}

export function BatchDeleteDialog({
  isOpen,
  onClose,
  resourceIds,
  folderIds,
  sampleNames = [],
  onSuccess,
}: BatchDeleteDialogProps) {
  const { deleteOptimistic } = useOptimisticDelete();
  const deleteButtonRef = useRef<HTMLButtonElement | null>(null);

  const totalCount = resourceIds.length + folderIds.length;
  const hasFolders = folderIds.length > 0;

  const handleDelete = useCallback(() => {
    // 1. Immediately dismiss modal dialog (0ms)
    onClose();
    // 2. Immediately notify parent (e.g. clear selection) (0ms)
    onSuccess?.();
    // 3. Trigger optimistic deletion across caches & start background sync (0ms)
    deleteOptimistic({
      resourceIds,
      folderIds,
    });
  }, [onClose, onSuccess, deleteOptimistic, resourceIds, folderIds]);

  useEffect(() => {
    if (!isOpen) return;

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
  }, [isOpen, handleDelete]);

  return (
    <Dialog isOpen={isOpen} onClose={onClose} maxWidth="md">
      <DialogHeader
        icon={
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-rose-500/10 text-rose-600 dark:text-rose-400">
            <Trash2 className="h-5 w-5" />
          </div>
        }
        title={`Delete ${totalCount} ${totalCount === 1 ? 'Item' : 'Items'}`}
        subtitle="This action cannot be undone"
        onClose={onClose}
      />

      <div className="mt-4 space-y-3">
        <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
          Are you sure you want to delete{' '}
          <strong className="text-[var(--text-primary)]">
            {resourceIds.length > 0 ? `${resourceIds.length} resource${resourceIds.length > 1 ? 's' : ''}` : ''}
            {resourceIds.length > 0 && folderIds.length > 0 ? ' and ' : ''}
            {folderIds.length > 0 ? `${folderIds.length} folder${folderIds.length > 1 ? 's' : ''}` : ''}
          </strong>
          ?
        </p>

        {sampleNames.length > 0 && (
          <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)] p-2.5 max-h-28 overflow-y-auto">
            <ul className="space-y-1 text-xs text-[var(--text-muted)] font-mono">
              {sampleNames.slice(0, 5).map((name, i) => (
                <li key={i} className="truncate">• {name}</li>
              ))}
              {sampleNames.length > 5 && (
                <li className="text-[11px] text-[var(--text-muted)] italic">
                  + {sampleNames.length - 5} more items...
                </li>
              )}
            </ul>
          </div>
        )}

        {hasFolders && (
          <div className="flex items-start gap-2 rounded-xl bg-amber-500/10 border border-amber-500/20 p-2.5 text-xs text-amber-600 dark:text-amber-400">
            <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
            <span>
              Deleting folders will also remove all nested files and sub-folders inside them.
            </span>
          </div>
        )}
      </div>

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
