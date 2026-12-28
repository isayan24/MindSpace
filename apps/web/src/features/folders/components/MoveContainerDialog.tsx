import { useState, useEffect, useMemo } from 'react';
import { useMutation, useQueryClient, useQuery } from '@tanstack/react-query';
import { api, type NodeItem } from '../../../lib/api';
import { getSelfAndDescendantIds, buildIndentedNodeOptions } from '../utils/nodeTree';
import { MoveRight, Loader2 } from 'lucide-react';
import { Dialog, DialogHeader, DialogFooter } from '../../../components/ui/Dialog';

export interface MoveContainerDialogProps {
  node: NodeItem | null;
  currentWorkspaceId?: string;
  isOpen: boolean;
  onClose: () => void;
  onMoved?: (moved: NodeItem) => void;
}

export function MoveContainerDialog({
  node,
  currentWorkspaceId,
  isOpen,
  onClose,
  onMoved,
}: MoveContainerDialogProps) {
  const queryClient = useQueryClient();
  const [selectedWorkspaceId, setSelectedWorkspaceId] = useState<string>(
    currentWorkspaceId || '',
  );
  const [selectedParentId, setSelectedParentId] = useState<string>('root');
  const [folderQuery, setFolderQuery] = useState('');
  const [error, setError] = useState<string | null>(null);

  // Fetch workspaces for destination picker
  const { data: workspaces = [] } = useQuery({
    queryKey: ['workspaces'],
    queryFn: () => api.workspaces.list(),
    enabled: isOpen,
  });

  // Fetch ALL candidate folders in the selected workspace (including nested subfolders)
  const {
    data: candidateNodes = [],
    isLoading: isLoadingFolders,
    isError: isFoldersError,
  } = useQuery({
    queryKey: ['nodes', selectedWorkspaceId, { all: true }],
    queryFn: () => api.nodes.list(selectedWorkspaceId, { all: true }),
    enabled: isOpen && !!selectedWorkspaceId,
  });

  const folderOptions = useMemo(() => {
    const excluded = node ? getSelfAndDescendantIds(candidateNodes, [node.id]) : new Set<string>();
    return buildIndentedNodeOptions(candidateNodes, excluded);
  }, [candidateNodes, node]);

  const visibleFolderOptions = useMemo(() => {
    const q = folderQuery.trim().toLowerCase();
    if (!q) return folderOptions;
    return folderOptions.filter(
      ({ node: n, pathLabel }) =>
        n.name.toLowerCase().includes(q) || pathLabel.toLowerCase().includes(q),
    );
  }, [folderOptions, folderQuery]);

  useEffect(() => {
    if (node && isOpen) {
      setSelectedWorkspaceId(node.workspaceId || currentWorkspaceId || '');
      setSelectedParentId(node.parentNodeId ?? 'root');
      setFolderQuery('');
      setError(null);
    }
  }, [node, isOpen, currentWorkspaceId]);

  const mutation = useMutation({
    mutationFn: () =>
      api.nodes.move(node!.id, {
        workspaceId: selectedWorkspaceId,
        parentNodeId: selectedParentId === 'root' ? null : selectedParentId,
      }),
    onSuccess: (moved) => {
      queryClient.invalidateQueries({ queryKey: ['nodes', node!.workspaceId] });
      queryClient.invalidateQueries({ queryKey: ['nodes', selectedWorkspaceId] });
      queryClient.invalidateQueries({ queryKey: ['node'] });
      queryClient.invalidateQueries({ queryKey: ['workspaces'] });
      onClose();
      if (onMoved) onMoved(moved);
    },
    onError: (err: Error) => {
      setError(err.message);
    },
  });

  if (!node) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    mutation.mutate();
  };

  return (
    <Dialog isOpen={isOpen} onClose={onClose} maxWidth="sm">
      <DialogHeader
        icon={<MoveRight className="h-4 w-4 text-[var(--primary)]" />}
        title={`Move "${node.name}"`}
        onClose={onClose}
      />

      <form onSubmit={handleSubmit} className="mt-4 space-y-4">
        {/* Destination Workspace */}
        <div>
          <label
            htmlFor="destination-workspace"
            className="block text-xs font-medium text-[var(--text-secondary)] mb-1.5"
          >
            Destination Workspace
          </label>
          <select
            id="destination-workspace"
            value={selectedWorkspaceId}
            onChange={(e) => {
              setSelectedWorkspaceId(e.target.value);
              setSelectedParentId('root');
              setFolderQuery('');
              if (error) setError(null);
            }}
            className="w-full rounded-lg border border-[var(--border)] bg-[var(--surface-subtle)] px-3 py-2 text-xs text-[var(--text-primary)] focus:border-[var(--primary)] focus:outline-hidden transition-colors"
          >
            {workspaces.map((ws) => (
              <option key={ws.id} value={ws.id}>
                {ws.name}
              </option>
            ))}
          </select>
        </div>

        {/* Destination Folder */}
        <div>
          <label
            htmlFor="destination-folder"
            className="block text-xs font-medium text-[var(--text-secondary)] mb-1.5"
          >
            Destination Folder
          </label>
          {(folderOptions.length > 50 || folderQuery.length > 0) && (
            <input
              type="text"
              value={folderQuery}
              onChange={(e) => {
                const nextQuery = e.target.value;
                setFolderQuery(nextQuery);
                const q = nextQuery.trim().toLowerCase();
                if (q && selectedParentId !== 'root') {
                  const stillVisible = folderOptions.some(
                    ({ node: n, pathLabel }) =>
                      n.id === selectedParentId &&
                      (n.name.toLowerCase().includes(q) || pathLabel.toLowerCase().includes(q)),
                  );
                  if (!stillVisible) {
                    setSelectedParentId('root');
                  }
                }
              }}
              placeholder="Filter folders..."
              className="mb-1.5 w-full rounded-lg border border-[var(--border)] bg-[var(--surface)] px-2.5 py-1.5 text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--primary)] focus:outline-hidden"
            />
          )}
          {isLoadingFolders ? (
            <p className="py-2 text-xs text-[var(--text-muted)]">Loading folders...</p>
          ) : isFoldersError ? (
            <p className="py-2 text-xs text-red-500">Failed to load folders.</p>
          ) : (
            <select
              id="destination-folder"
              value={selectedParentId}
              onChange={(e) => {
                setSelectedParentId(e.target.value);
                if (error) setError(null);
              }}
              className="w-full rounded-lg border border-[var(--border)] bg-[var(--surface-subtle)] px-3 py-2 text-xs text-[var(--text-primary)] focus:border-[var(--primary)] focus:outline-hidden transition-colors"
            >
              <option value="root">Workspace Root (Top level)</option>
              {visibleFolderOptions.map(({ node: n, depth, pathLabel }) => (
                <option key={n.id} value={n.id} title={pathLabel}>
                  {'\u00A0'.repeat(depth * 3)}📁 {n.name}
                </option>
              ))}
            </select>
          )}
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
            className="btn-editorial py-1.5 px-3"
          >
            {mutation.isPending && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
            <span>Move Container</span>
          </button>
        </DialogFooter>
      </form>
    </Dialog>
  );
}
