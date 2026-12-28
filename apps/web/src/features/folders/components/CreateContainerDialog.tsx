import { useState, useEffect } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api, type NodeItem } from '../../../lib/api';
import { Folder, Loader2 } from 'lucide-react';
import { Dialog, DialogHeader, DialogFooter } from '../../../components/ui/Dialog';

export interface CreateContainerDialogProps {
  isOpen: boolean;
  onClose: () => void;
  workspaceId: string;
  parentNodeId?: string | null;
  parentName?: string;
  onCreated?: (node: NodeItem) => void;
}

export function CreateContainerDialog({
  isOpen,
  onClose,
  workspaceId,
  parentNodeId,
  parentName,
  onCreated,
}: CreateContainerDialogProps) {
  const [name, setName] = useState('');
  const [error, setError] = useState<string | null>(null);
  const queryClient = useQueryClient();

  useEffect(() => {
    if (isOpen) {
      setName('');
      setError(null);
    }
  }, [isOpen]);

  const mutation = useMutation({
    mutationFn: (containerName: string) =>
      api.nodes.create(workspaceId, {
        name: containerName,
        parentNodeId: parentNodeId ?? null,
      }),
    onSuccess: (newNode) => {
      queryClient.invalidateQueries({ queryKey: ['nodes', workspaceId] });
      if (parentNodeId) {
        queryClient.invalidateQueries({ queryKey: ['node', parentNodeId] });
      }
      queryClient.invalidateQueries({ queryKey: ['workspaces'] });
      onClose();
      if (onCreated) onCreated(newNode);
    },
    onError: (err: Error) => {
      setError(err.message);
    },
  });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      setError('Container name is required');
      return;
    }
    mutation.mutate(name.trim());
  };

  return (
    <Dialog isOpen={isOpen} onClose={onClose} maxWidth="sm">
      <DialogHeader
        icon={
          <div className="flex h-7 w-7 items-center justify-center rounded-md bg-amber-500/10 text-amber-600 dark:text-amber-400">
            <Folder className="h-4 w-4" />
          </div>
        }
        title={parentName ? `New Folder in "${parentName}"` : 'New Container'}
        onClose={onClose}
      />

      <form onSubmit={handleSubmit} className="mt-4 space-y-4">
        <div>
          <label
            htmlFor="container-name"
            className="block text-xs font-medium text-[var(--text-secondary)] mb-1.5"
          >
            Container Name
          </label>
          <input
            id="container-name"
            type="text"
            autoFocus
            value={name}
            onChange={(e) => {
              setName(e.target.value);
              if (error) setError(null);
            }}
            placeholder="e.g. Documentation, Tutorials, Inspiration"
            className="w-full rounded-lg border border-[var(--border)] bg-[var(--surface-subtle)] px-3 py-2 text-xs text-[var(--text-primary)] placeholder-[var(--text-muted)] focus:border-[var(--primary)] focus:outline-hidden transition-colors"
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
            <span>Create Container</span>
          </button>
        </DialogFooter>
      </form>
    </Dialog>
  );
}
