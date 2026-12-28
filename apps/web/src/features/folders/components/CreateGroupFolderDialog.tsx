import { useState, useEffect } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api, type NodeItem, type ResourceItem } from '../../../lib/api';
import { FolderPlus, Loader2, FileText, Image as ImageIcon, Globe } from 'lucide-react';
import { Dialog, DialogHeader, DialogFooter } from '../../../components/ui/Dialog';

export interface CreateGroupFolderDialogProps {
  isOpen: boolean;
  onClose: () => void;
  workspaceId: string;
  parentNodeId?: string | null;
  resources: ResourceItem[];
  onCreated?: (node: NodeItem) => void;
}

export function CreateGroupFolderDialog({
  isOpen,
  onClose,
  workspaceId,
  parentNodeId,
  resources,
  onCreated,
}: CreateGroupFolderDialogProps) {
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
    mutationFn: (folderName: string) =>
      api.nodes.createWithResources(workspaceId, {
        name: folderName,
        parentNodeId: parentNodeId ?? null,
        resourceIds: resources.map((r) => r.id),
      }),
    onSuccess: (newNode) => {
      // Invalidate nodes queries
      queryClient.invalidateQueries({ queryKey: ['nodes', workspaceId] });
      if (parentNodeId) {
        queryClient.invalidateQueries({ queryKey: ['node', parentNodeId] });
      }
      queryClient.invalidateQueries({ queryKey: ['workspaces'] });

      // Invalidate resources queries for current container so grouped resources disappear from root
      queryClient.invalidateQueries({
        queryKey: ['resources', workspaceId, parentNodeId ?? null],
      });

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
      setError('Folder name is required');
      return;
    }
    mutation.mutate(name.trim());
  };

  const getResourceIcon = (resource: ResourceItem) => {
    if (resource.type === 'TEXT') {
      return <FileText className="h-3.5 w-3.5 text-purple-500" />;
    }
    if (resource.type === 'IMAGE') {
      return <ImageIcon className="h-3.5 w-3.5 text-emerald-500" />;
    }
    const faviconUrl = resource.metadata?.favicon as string | undefined;
    if (faviconUrl) {
      return <img src={faviconUrl} alt="" className="h-3.5 w-3.5 object-contain" />;
    }
    return <Globe className="h-3.5 w-3.5 text-[var(--text-muted)]" />;
  };

  return (
    <Dialog isOpen={isOpen} onClose={onClose} maxWidth="sm">
      <DialogHeader
        icon={
          <div className="flex h-7 w-7 items-center justify-center rounded-md bg-amber-500/10 text-amber-600 dark:text-amber-400">
            <FolderPlus className="h-4 w-4" />
          </div>
        }
        title="Group into New Folder"
        onClose={onClose}
      />

      <form onSubmit={handleSubmit} className="mt-4 space-y-4">
        <div>
          <label
            htmlFor="group-folder-name"
            className="block text-xs font-medium text-[var(--text-secondary)] mb-1.5"
          >
            Folder Name
          </label>
          <input
            id="group-folder-name"
            type="text"
            autoFocus
            value={name}
            onChange={(e) => {
              setName(e.target.value);
              if (error) setError(null);
            }}
            placeholder="e.g. Design Assets, Research, Project Links"
            className="w-full rounded-lg border border-[var(--border)] bg-[var(--surface-subtle)] px-3 py-2 text-xs text-[var(--text-primary)] placeholder-[var(--text-muted)] focus:border-[var(--primary)] focus:outline-hidden transition-colors"
          />
        </div>

        {/* Grouped items summary */}
        <div>
          <span className="block text-[11px] font-medium text-[var(--text-muted)] mb-1.5 uppercase tracking-wider">
            Items to group ({resources.length})
          </span>
          <div className="rounded-lg border border-[var(--border)] bg-[var(--surface-subtle)]/60 divide-y divide-[var(--border-subtle)] overflow-hidden">
            {resources.map((res) => (
              <div key={res.id} className="flex items-center gap-2 px-2.5 py-1.5 text-xs text-[var(--text-secondary)]">
                <div className="flex h-4 w-4 shrink-0 items-center justify-center">
                  {getResourceIcon(res)}
                </div>
                <span className="truncate font-medium">{res.title}</span>
              </div>
            ))}
          </div>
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
            disabled={mutation.isPending}
            className="btn-editorial py-1.5 px-3.5"
          >
            {mutation.isPending && <Loader2 className="h-3 w-3 animate-spin" />}
            <span>Create & Group</span>
          </button>
        </DialogFooter>
      </form>
    </Dialog>
  );
}
