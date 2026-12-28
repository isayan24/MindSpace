import { useState, useEffect } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api, type ResourceItem, type WorkspaceItem, type NodeItem } from '../../../../lib/api';
import { FolderInput, Folder, Check, Loader2, AlertCircle } from 'lucide-react';
import { Dialog, DialogHeader, DialogFooter } from '../../../../components/ui/Dialog';

export interface MoveResourceDialogProps {
  resource: ResourceItem | null;
  isOpen: boolean;
  onClose: () => void;
  onSuccess?: () => void;
}

export function MoveResourceDialog({
  resource,
  isOpen,
  onClose,
  onSuccess,
}: MoveResourceDialogProps) {
  const queryClient = useQueryClient();
  const [selectedWorkspaceId, setSelectedWorkspaceId] = useState<string>('');
  const [selectedParentNodeId, setSelectedParentNodeId] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  // Fetch all workspaces
  const { data: workspaces = [] } = useQuery<WorkspaceItem[]>({
    queryKey: ['workspaces'],
    queryFn: api.workspaces.list,
    enabled: isOpen,
  });

  // Set default workspace to resource's current workspace
  useEffect(() => {
    if (resource && isOpen) {
      setSelectedWorkspaceId(resource.workspaceId || (workspaces[0]?.id ?? ''));
      setSelectedParentNodeId(resource.parentNodeId);
      setErrorMessage(null);
    }
  }, [resource, isOpen, workspaces]);

  // Fetch folders inside the selected workspace
  const { data: nodes = [] } = useQuery<NodeItem[]>({
    queryKey: ['nodes', selectedWorkspaceId],
    queryFn: () => (selectedWorkspaceId ? api.nodes.list(selectedWorkspaceId) : Promise.resolve([])),
    enabled: isOpen && !!selectedWorkspaceId,
  });

  const moveMutation = useMutation({
    mutationFn: (data: { workspaceId: string | null; parentNodeId: string | null }) =>
      api.resources.move(resource!.id, data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['resources'] });
      queryClient.invalidateQueries({ queryKey: ['workspaces'] });
      queryClient.invalidateQueries({ queryKey: ['nodes'] });
      onSuccess?.();
      onClose();
    },
    onError: (err: Error) => {
      setErrorMessage(err.message || 'Failed to move resource');
    },
  });

  if (!resource) return null;

  const handleMove = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedWorkspaceId) {
      if (resource.workspaceId === null) {
        setErrorMessage('This resource is already in Unorganized.');
        return;
      }
      setErrorMessage(null);
      moveMutation.mutate({
        workspaceId: null,
        parentNodeId: null,
      });
      return;
    }

    setErrorMessage(null);
    moveMutation.mutate({
      workspaceId: selectedWorkspaceId,
      parentNodeId: selectedParentNodeId,
    });
  };

  return (
    <Dialog isOpen={isOpen} onClose={onClose} maxWidth="lg">
      <DialogHeader
        icon={
          <div className="flex h-10 w-10 items-center justify-center border border-[var(--primary-border)] bg-[var(--primary-soft)] text-[var(--primary)]">
            <FolderInput className="h-5 w-5" />
          </div>
        }
        title="Move Resource"
        subtitle="Select target workspace or folder"
        onClose={onClose}
      />

      {errorMessage && (
        <div className="mt-4 flex items-start gap-2.5 rounded-xl bg-rose-500/10 border border-rose-500/20 p-3 text-xs text-rose-600 dark:text-rose-400">
          <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
          <span>{errorMessage}</span>
        </div>
      )}

      <form onSubmit={handleMove} className="mt-4 space-y-4">
        {/* Target Workspace Selector */}
        <div className="space-y-1.5">
          <label htmlFor="target-workspace" className="text-xs font-semibold text-[var(--text-secondary)]">
            Destination Workspace
          </label>
          <select
            id="target-workspace"
            value={selectedWorkspaceId}
            onChange={(e) => {
              setSelectedWorkspaceId(e.target.value);
              setSelectedParentNodeId(null);
            }}
            disabled={moveMutation.isPending}
            className="w-full rounded-xl border border-[var(--border)] bg-[var(--surface-subtle)] px-3.5 py-2.5 text-xs text-[var(--text-primary)] focus:border-[var(--primary)] focus:bg-[var(--surface)] focus:outline-none transition-colors"
          >
            <option value="">📥 Unorganized (Inbox / My Saves Root)</option>
            {workspaces.map((ws) => (
              <option key={ws.id} value={ws.id}>
                {ws.name}
              </option>
            ))}
          </select>
        </div>

        {/* Folder Destination Selector (Only if workspace is selected) */}
        {selectedWorkspaceId ? (
          <div className="space-y-1.5">
            <span className="text-xs font-semibold text-[var(--text-secondary)]">
              Destination Location
            </span>
            <div className="max-h-48 overflow-y-auto rounded-xl border border-[var(--border)] bg-[var(--surface-subtle)] p-2 space-y-1">
              {/* Option: Workspace Root */}
              <button
                type="button"
                onClick={() => setSelectedParentNodeId(null)}
                className={`flex w-full items-center justify-between rounded-control px-3 py-2 text-xs transition-colors cursor-pointer ${
                  selectedParentNodeId === null
                    ? 'bg-[var(--primary)] text-[var(--on-primary)] font-semibold'
                    : 'text-[var(--text-primary)] hover:bg-[var(--surface-hover)]'
                }`}
              >
                <div className="flex items-center gap-2">
                  <Folder className="h-3.5 w-3.5" />
                  <span>Workspace Root (No Folder)</span>
                </div>
                {selectedParentNodeId === null && <Check className="h-3.5 w-3.5" />}
              </button>

              {/* Folders in selected workspace */}
              {nodes.map((n) => (
                <button
                  key={n.id}
                  type="button"
                  onClick={() => setSelectedParentNodeId(n.id)}
                  className={`flex w-full items-center justify-between rounded-control px-3 py-2 text-xs transition-colors cursor-pointer ${
                    selectedParentNodeId === n.id
                      ? 'bg-[var(--primary)] text-[var(--on-primary)] font-semibold'
                      : 'text-[var(--text-primary)] hover:bg-[var(--surface-hover)]'
                  }`}
                >
                  <div className="flex items-center gap-2">
                    <Folder className={`h-3.5 w-3.5 ${selectedParentNodeId === n.id ? 'text-[var(--on-primary)]' : 'text-[var(--container)]'}`} />
                    <span>{n.name}</span>
                  </div>
                  {selectedParentNodeId === n.id && <Check className="h-3.5 w-3.5" />}
                </button>
              ))}
            </div>
          </div>
        ) : (
          <div className="rounded-card border border-dashed border-[var(--border)] bg-[var(--surface-well)] p-3.5 text-center text-xs text-[var(--text-muted)]">
            Resource will be moved to your <span className="font-semibold text-[var(--primary)]">Unorganized Inbox</span> (root My Saves).
          </div>
        )}

        <DialogFooter>
          <button
            type="button"
            onClick={onClose}
            disabled={moveMutation.isPending}
            className="btn-editorial-ghost py-1.5 px-4"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={moveMutation.isPending || (!selectedWorkspaceId && resource.workspaceId === null)}
            className="btn-editorial py-1.5 px-4"
          >
            {moveMutation.isPending ? (
              <>
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                <span>Moving...</span>
              </>
            ) : (
              <span>Confirm Move</span>
            )}
          </button>
        </DialogFooter>
      </form>
    </Dialog>
  );
}
