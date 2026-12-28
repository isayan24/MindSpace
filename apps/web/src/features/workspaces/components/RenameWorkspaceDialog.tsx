import { useState, useEffect } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api, type WorkspaceItem } from '../../../lib/api';
import { Loader2 } from 'lucide-react';
import { Dialog, DialogHeader, DialogFooter } from '../../../components/ui/Dialog';

export interface RenameWorkspaceDialogProps {
  workspace: WorkspaceItem | null;
  isOpen: boolean;
  onClose: () => void;
}

export function RenameWorkspaceDialog({
  workspace,
  isOpen,
  onClose,
}: RenameWorkspaceDialogProps) {
  const [name, setName] = useState('');
  const [error, setError] = useState<string | null>(null);
  const queryClient = useQueryClient();

  useEffect(() => {
    if (workspace && isOpen) {
      setName(workspace.name);
      setError(null);
    }
  }, [workspace, isOpen]);

  const mutation = useMutation({
    mutationFn: (newName: string) =>
      api.workspaces.update(workspace!.id, { name: newName }),
    onSuccess: (updated) => {
      queryClient.invalidateQueries({ queryKey: ['workspaces'] });
      queryClient.invalidateQueries({ queryKey: ['workspace', updated.id] });
      onClose();
    },
    onError: (err: Error) => {
      setError(err.message);
    },
  });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      setError('Workspace name is required');
      return;
    }
    mutation.mutate(name.trim());
  };

  if (!workspace) return null;

  return (
    <Dialog isOpen={isOpen} onClose={onClose} maxWidth="sm">
      <DialogHeader
        title="Rename Workspace"
        onClose={onClose}
      />

      <form onSubmit={handleSubmit} className="mt-4 space-y-4">
        <div>
          <label htmlFor="rename-workspace" className="block text-xs font-medium text-[var(--text-secondary)] mb-1.5">
            Workspace Name
          </label>
          <input
            id="rename-workspace"
            type="text"
            autoFocus
            value={name}
            onChange={(e) => {
              setName(e.target.value);
              if (error) setError(null);
            }}
            className="w-full rounded-lg border border-[var(--border)] bg-[var(--surface-subtle)] px-3 py-2 text-xs text-[var(--text-primary)] focus:border-[var(--primary)] focus:outline-hidden transition-colors"
          />
        </div>

        {error && <p className="text-xs text-red-500">{error}</p>}

        <DialogFooter>
          <button
            type="button"
            onClick={onClose}
            className="btn-editorial-ghost py-1.5 px-3"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={mutation.isPending || !name.trim()}
            className="btn-editorial py-1.5 px-3"
          >
            {mutation.isPending && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
            <span>Save Changes</span>
          </button>
        </DialogFooter>
      </form>
    </Dialog>
  );
}
