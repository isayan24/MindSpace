import { useState, useEffect, useMemo, useRef } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api, type WorkspaceItem, type NodeItem } from '../../../../lib/api';
import {
  buildIndentedNodeOptions,
  getSelfAndDescendantIds,
} from '../../../folders/utils/nodeTree';
import { FolderInput, Folder, Check, Loader2, AlertCircle, Ban, Search } from 'lucide-react';
import { Dialog, DialogHeader, DialogFooter } from '../../../../components/ui/Dialog';

export interface BatchMoveDialogProps {
  isOpen: boolean;
  onClose: () => void;
  resourceIds: string[];
  folderIds: string[];
  currentWorkspaceId?: string;
  hideUnorganized?: boolean;
  onSuccess?: (movedResourceIds: string[]) => void;
}

export function BatchMoveDialog({
  isOpen,
  onClose,
  resourceIds,
  folderIds,
  currentWorkspaceId,
  hideUnorganized = false,
  onSuccess,
}: BatchMoveDialogProps) {
  const queryClient = useQueryClient();
  const [selectedWorkspaceId, setSelectedWorkspaceId] = useState<string>('');
  const [selectedParentNodeId, setSelectedParentNodeId] = useState<string | null>(null);
  const [folderQuery, setFolderQuery] = useState('');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const hasFolders = folderIds.length > 0;
  const totalCount = resourceIds.length + folderIds.length;

  // Fetch workspaces
  const { data: workspaces = [] } = useQuery<WorkspaceItem[]>({
    queryKey: ['workspaces'],
    queryFn: api.workspaces.list,
    enabled: isOpen,
  });

  const wasOpenRef = useRef(false);
  const userSelectedWorkspaceRef = useRef(false);
  useEffect(() => {
    if (isOpen && !wasOpenRef.current) {
      userSelectedWorkspaceRef.current = false;
      setSelectedWorkspaceId(currentWorkspaceId || workspaces[0]?.id || '');
      setSelectedParentNodeId(null);
      setFolderQuery('');
      setErrorMessage(null);
    } else if (
      isOpen &&
      !userSelectedWorkspaceRef.current &&
      !selectedWorkspaceId &&
      !currentWorkspaceId &&
      workspaces[0]?.id
    ) {
      setSelectedWorkspaceId(workspaces[0].id);
    }
    wasOpenRef.current = isOpen;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, currentWorkspaceId, workspaces]);

  // Fetch folders inside the selected workspace
  const { data: nodes = [], isLoading: isLoadingNodes } = useQuery<NodeItem[]>({
    queryKey: ['nodes', selectedWorkspaceId, { all: true }],
    queryFn: () =>
      selectedWorkspaceId ? api.nodes.list(selectedWorkspaceId, { all: true }) : Promise.resolve([]),
    enabled: isOpen && !!selectedWorkspaceId,
  });

  // Calculate disabled folder IDs to prevent circular nesting:
  // Any folder in folderIds + all of its descendants
  const disabledFolderIds = useMemo(
    () => getSelfAndDescendantIds(nodes, folderIds),
    [folderIds, nodes],
  );

  const orderedNodes = useMemo(() => buildIndentedNodeOptions(nodes), [nodes]);
  const visibleNodes = useMemo(() => {
    const q = folderQuery.trim().toLowerCase();
    if (!q) return orderedNodes;
    return orderedNodes.filter(
      ({ node, pathLabel }) =>
        node.name.toLowerCase().includes(q) || pathLabel.toLowerCase().includes(q),
    );
  }, [orderedNodes, folderQuery]);

  const moveMutation = useMutation({
    mutationFn: async (target: { workspaceId: string | null; parentNodeId: string | null }) => {
      const movedResourceIds = [...resourceIds];
      await api.batch.move({
        resourceIds: movedResourceIds,
        folderIds: [...folderIds],
        target,
      });
      return movedResourceIds;
    },
    onSuccess: (movedResourceIds) => {
      queryClient.invalidateQueries({ queryKey: ['resources'] });
      queryClient.invalidateQueries({ queryKey: ['workspaces'] });
      queryClient.invalidateQueries({ queryKey: ['nodes'] });
      queryClient.invalidateQueries({ queryKey: ['node'] });
      onSuccess?.(movedResourceIds);
      onClose();
    },
    onError: (err: Error) => {
      setErrorMessage(err.message || 'Failed to move items');
    },
  });

  const handleMove = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedWorkspaceId) {
      if (hasFolders || hideUnorganized) {
        setErrorMessage(
          hideUnorganized
            ? 'Please select a destination workspace.'
            : 'Folders cannot be moved to Unorganized. Please select a workspace.',
        );
        return;
      }
      setErrorMessage(null);
      moveMutation.mutate({
        workspaceId: null,
        parentNodeId: null,
      });
      return;
    }

    if (selectedParentNodeId && disabledFolderIds.has(selectedParentNodeId)) {
      setErrorMessage('Cannot move items into a selected folder or its sub-folder.');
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
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-blue-500/10 text-[var(--primary)]">
            <FolderInput className="h-5 w-5" />
          </div>
        }
        title={`Move ${totalCount} ${totalCount === 1 ? 'Item' : 'Items'}`}
        subtitle={`Select target destination for ${resourceIds.length > 0 ? `${resourceIds.length} resource${resourceIds.length > 1 ? 's' : ''}` : ''}${resourceIds.length > 0 && folderIds.length > 0 ? ' and ' : ''}${folderIds.length > 0 ? `${folderIds.length} folder${folderIds.length > 1 ? 's' : ''}` : ''}`}
        onClose={onClose}
      />

      {errorMessage && (
        <div className="mt-4 flex items-start gap-2.5 rounded-xl bg-rose-500/10 border border-rose-500/20 p-3 text-xs text-rose-600 dark:text-rose-400">
          <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
          <span>{errorMessage}</span>
        </div>
      )}

      <form onSubmit={handleMove} className="mt-4 space-y-4">
        {/* Workspace Destination Selector */}
        <div>
          <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1.5">
            Destination Workspace
          </label>
          <div className="grid grid-cols-2 gap-2 max-h-36 overflow-y-auto p-1">
            {!hasFolders && !hideUnorganized && (
              <button
                type="button"
                onClick={() => {
                  userSelectedWorkspaceRef.current = true;
                  setSelectedWorkspaceId('');
                  setSelectedParentNodeId(null);
                  setFolderQuery('');
                }}
                className={`flex items-center justify-between rounded-xl border p-2.5 text-left transition-all cursor-pointer ${
                  selectedWorkspaceId === ''
                    ? 'border-[var(--primary)] bg-[var(--primary)]/10 text-[var(--primary)] font-medium shadow-xs'
                    : 'border-[var(--border)] bg-[var(--surface-subtle)] text-[var(--text-secondary)] hover:border-[var(--border-strong)]'
                }`}
              >
                <span className="truncate text-xs">Unorganized</span>
                {selectedWorkspaceId === '' && <Check className="h-3.5 w-3.5 shrink-0" />}
              </button>
            )}

            {workspaces.map((ws) => (
              <button
                key={ws.id}
                type="button"
                onClick={() => {
                  userSelectedWorkspaceRef.current = true;
                  setSelectedWorkspaceId(ws.id);
                  setSelectedParentNodeId(null);
                  setFolderQuery('');
                }}
                className={`flex items-center justify-between rounded-xl border p-2.5 text-left transition-all cursor-pointer ${
                  selectedWorkspaceId === ws.id
                    ? 'border-[var(--primary)] bg-[var(--primary)]/10 text-[var(--primary)] font-medium shadow-xs'
                    : 'border-[var(--border)] bg-[var(--surface-subtle)] text-[var(--text-secondary)] hover:border-[var(--border-strong)]'
                }`}
              >
                <span className="truncate text-xs">{ws.name}</span>
                {selectedWorkspaceId === ws.id && <Check className="h-3.5 w-3.5 shrink-0" />}
              </button>
            ))}
          </div>
        </div>

        {/* Folder Destination Selector */}
        {selectedWorkspaceId && (
          <div>
            <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1.5">
              Folder Destination (Optional)
            </label>
            <div className="max-h-48 overflow-y-auto rounded-xl border border-[var(--border)] bg-[var(--surface-subtle)] p-2 space-y-1">
              {/* Root of workspace */}
              <button
                type="button"
                onClick={() => setSelectedParentNodeId(null)}
                className={`flex w-full items-center justify-between rounded-lg px-2.5 py-1.5 text-left text-xs transition-colors cursor-pointer ${
                  selectedParentNodeId === null
                    ? 'bg-[var(--primary)]/15 text-[var(--primary)] font-medium'
                    : 'text-[var(--text-secondary)] hover:bg-[var(--surface-hover)]'
                }`}
              >
                <div className="flex items-center gap-2">
                  <Folder className="h-3.5 w-3.5 opacity-70" />
                  <span>Workspace Root (No folder)</span>
                </div>
                {selectedParentNodeId === null && <Check className="h-3.5 w-3.5" />}
              </button>

              {(nodes.length > 50 || folderQuery.length > 0) && (
                <div className="relative mb-1.5 px-1">
                  <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-3 w-3 text-[var(--text-muted)]" />
                  <input
                    type="text"
                    value={folderQuery}
                    onChange={(e) => setFolderQuery(e.target.value)}
                    placeholder="Filter folders..."
                    className="w-full rounded-md border border-[var(--border)] bg-[var(--surface)] py-1 pl-7 pr-2 text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none focus:border-[var(--primary)]"
                  />
                </div>
              )}

              {isLoadingNodes ? (
                <div className="flex items-center justify-center py-4 text-xs text-[var(--text-muted)]">
                  <Loader2 className="h-4 w-4 animate-spin mr-1.5" /> Loading folders...
                </div>
              ) : nodes.length === 0 ? (
                <div className="py-2 text-center text-xs text-[var(--text-muted)]">
                  No folders in this workspace
                </div>
              ) : visibleNodes.length === 0 ? (
                <div className="py-2 text-center text-xs text-[var(--text-muted)]">
                  No folders match "{folderQuery.trim()}"
                </div>
              ) : (
                visibleNodes.map(({ node, depth, pathLabel }) => {
                  const isDisabled = disabledFolderIds.has(node.id);
                  const isSelected = selectedParentNodeId === node.id;

                  return (
                    <button
                      key={node.id}
                      type="button"
                      disabled={isDisabled}
                      onClick={() => !isDisabled && setSelectedParentNodeId(node.id)}
                      style={{ paddingLeft: `${10 + Math.min(depth, 8) * 14}px` }}
                      className={`flex w-full items-center justify-between rounded-lg pr-2.5 py-1.5 text-left text-xs transition-colors ${
                        isDisabled
                          ? 'opacity-40 cursor-not-allowed text-[var(--text-muted)]'
                          : isSelected
                            ? 'bg-[var(--primary)]/15 text-[var(--primary)] font-medium cursor-pointer'
                            : 'text-[var(--text-secondary)] hover:bg-[var(--surface-hover)] cursor-pointer'
                      }`}
                      title={
                        isDisabled
                          ? 'Cannot move items into a moving folder or its descendant'
                          : pathLabel
                      }
                    >
                      <div className="flex items-center gap-2 truncate">
                        {isDisabled ? (
                          <Ban className="h-3.5 w-3.5 text-rose-500 shrink-0" />
                        ) : (
                          <Folder className="h-3.5 w-3.5 opacity-70 shrink-0" />
                        )}
                        <span className="truncate">{node.name}</span>
                        {isDisabled && (
                          <span className="text-[10px] text-rose-500 font-mono">(invalid target)</span>
                        )}
                      </div>
                      {isSelected && !isDisabled && <Check className="h-3.5 w-3.5 shrink-0" />}
                    </button>
                  );
                })
              )}
            </div>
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
            disabled={moveMutation.isPending}
            className="btn-editorial py-1.5 px-4"
          >
            {moveMutation.isPending ? (
              <>
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                <span>Moving...</span>
              </>
            ) : (
              <span>Move {totalCount} {totalCount === 1 ? 'Item' : 'Items'}</span>
            )}
          </button>
        </DialogFooter>
      </form>
    </Dialog>
  );
}
