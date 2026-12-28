import { useState, useEffect } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api, type WorkspaceItem } from '../../../lib/api';
import { AlertTriangle, Loader2 } from 'lucide-react';
import { Dialog, DialogFooter } from '../../../components/ui/Dialog';

export interface DeleteWorkspaceDialogProps {
  workspace: WorkspaceItem | null;
  isOpen: boolean;
  onClose: () => void;
  onDeleted?: () => void;
}

export function DeleteWorkspaceDialog({
  workspace,
  isOpen,
  onClose,
  onDeleted,
}: DeleteWorkspaceDialogProps) {
  const [error, setError] = useState<string | null>(null);
  const queryClient = useQueryClient();

  useEffect(() => {
    if (isOpen) setError(null);
  }, [isOpen]);

  const mutation = useMutation({
    mutationFn: () => api.workspaces.delete(workspace!.id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['workspaces'] });
      onClose();
      if (onDeleted) {
        onDeleted();
      }
    },
    onError: (err: Error) => {
      setError(err.message);
    },
  });

  if (!workspace) return null;

  return (
    <Dialog isOpen={isOpen} onClose={onClose} maxWidth="sm">
      <div className="flex items-center gap-3 text-red-500 pb-3 border-b border-[var(--border-subtle)]">
        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-red-500/10">
          <AlertTriangle className="h-5 w-5" />
        </div>
        <div>
          <h2 className="text-sm font-bold text-[var(--text-primary)]">Delete Workspace?</h2>
          <p className="text-xs text-[var(--text-secondary)]">This action cannot be undone.</p>
        </div>
      </div>

      <p className="mt-4 text-xs text-[var(--text-secondary)] leading-relaxed">
        Deleting <span className="font-semibold text-[var(--text-primary)]">&quot;{workspace.name}&quot;</span> will permanently remove this workspace and all nested resources and containers inside it.
      </p>

      {error && <p className="mt-2 text-xs text-red-500">{error}</p>}

      <DialogFooter className="mt-4">
        <button
          type="button"
          onClick={onClose}
          className="rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 py-1.5 text-xs font-medium text-[var(--text-secondary)] hover:bg-[var(--surface-hover)] transition-colors cursor-pointer"
        >
          Cancel
        </button>
        <button
          type="button"
          disabled={mutation.isPending}
          onClick={() => mutation.mutate()}
          className="flex items-center gap-1.5 rounded-lg bg-red-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-red-700 disabled:opacity-50 transition-colors shadow-xs cursor-pointer"
        >
          {mutation.isPending && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
          <span>Delete Workspace</span>
        </button>
      </DialogFooter>
    </Dialog>
  );
}
