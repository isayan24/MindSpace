import { useState, useRef, useEffect, useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import { api, type WorkspaceItem, type NodeItem } from '../../../lib/api';
import {
  Folder,
  ChevronDown,
  Check,
  Search,
  Building,
  FolderTree,
  Layers,
} from 'lucide-react';

export interface SaveLocationPickerProps {
  selectedWorkspaceId: string;
  selectedParentNodeId: string | null;
  onChange: (workspaceId: string, parentNodeId: string | null) => void;
  disabled?: boolean;
}

export function SaveLocationPicker({
  selectedWorkspaceId,
  selectedParentNodeId,
  onChange,
  disabled = false,
}: SaveLocationPickerProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const popoverRef = useRef<HTMLDivElement>(null);

  // Fetch all workspaces
  const { data: workspaces = [] } = useQuery<WorkspaceItem[]>({
    queryKey: ['workspaces'],
    queryFn: api.workspaces.list,
  });

  // Fetch all folders inside the selected workspace
  const { data: nodes = [], isLoading: isLoadingNodes } = useQuery<NodeItem[]>({
    queryKey: ['nodes', selectedWorkspaceId, 'all'],
    queryFn: () =>
      selectedWorkspaceId
        ? api.nodes.list(selectedWorkspaceId, { all: true })
        : Promise.resolve([]),
    enabled: !!selectedWorkspaceId,
  });

  // Close popover when clicking outside or pressing Escape
  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (popoverRef.current && !popoverRef.current.contains(event.target as Node)) {
        setIsOpen(false);
      }
    }
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        setIsOpen(false);
      }
    }
    if (isOpen) {
      document.addEventListener('mousedown', handleClickOutside);
      document.addEventListener('keydown', handleKeyDown);
    }
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen]);

  // Create node lookup map and compute hierarchy path for each folder
  const nodeMap = useMemo(() => {
    const map = new Map<string, NodeItem>();
    for (const node of nodes) {
      map.set(node.id, node);
    }
    return map;
  }, [nodes]);

  const folderPaths = useMemo(() => {
    return nodes.map((node) => {
      const parts: string[] = [node.name];
      let curr = node;
      let depth = 0;
      while (curr.parentNodeId && depth < 10) {
        depth++;
        const parent = nodeMap.get(curr.parentNodeId);
        if (!parent) break;
        parts.unshift(parent.name);
        curr = parent;
      }
      return {
        id: node.id,
        name: node.name,
        fullPath: parts.join(' / '),
        depth,
      };
    });
  }, [nodes, nodeMap]);

  // Current selected names
  const currentWorkspace = workspaces.find((w) => w.id === selectedWorkspaceId);
  const currentWorkspaceName = currentWorkspace?.name || 'Workspace';

  const currentFolder = folderPaths.find((f) => f.id === selectedParentNodeId);
  const currentFolderLabel = selectedParentNodeId === null
    ? 'Root (No folder)'
    : currentFolder?.fullPath || 'Selected Folder';

  // Filtered folders by search query
  const filteredFolders = useMemo(() => {
    if (!searchQuery.trim()) return folderPaths;
    const q = searchQuery.toLowerCase();
    return folderPaths.filter((f) => f.fullPath.toLowerCase().includes(q));
  }, [folderPaths, searchQuery]);

  return (
    <div className="relative" ref={popoverRef}>
      {/* Trigger Button */}
      <button
        type="button"
        disabled={disabled}
        onClick={() => setIsOpen((prev) => !prev)}
        className="flex w-full items-center justify-between gap-2 rounded-xl border border-[var(--border)] bg-[var(--surface-subtle)] px-3.5 py-2 text-xs text-[var(--text-primary)] hover:border-[var(--primary)] hover:bg-[var(--surface)] focus:border-[var(--primary)] focus:outline-none transition-all cursor-pointer disabled:opacity-50"
      >
        <div className="flex items-center gap-2 min-w-0">
          {!selectedWorkspaceId ? (
            <>
              <Layers className="h-4 w-4 text-cyan-500 shrink-0" />
              <span className="font-semibold text-[var(--text-primary)] truncate">
                Unorganized (Inbox)
              </span>
            </>
          ) : (
            <>
              <Folder className="h-4 w-4 text-amber-500 shrink-0" />
              <span className="font-medium text-[var(--text-secondary)] shrink-0">
                {currentWorkspaceName}
              </span>
              <span className="text-[var(--text-muted)]">/</span>
              <span className="font-semibold text-[var(--text-primary)] truncate">
                {currentFolderLabel}
              </span>
            </>
          )}
        </div>
        <ChevronDown
          className={`h-3.5 w-3.5 text-[var(--text-muted)] shrink-0 transition-transform ${
            isOpen ? 'rotate-180 text-[var(--primary)]' : ''
          }`}
        />
      </button>

      {/* Popover Dropdown */}
      {isOpen && (
        <div className="absolute left-0 right-0 top-full mt-1.5 z-50 rounded-xl border border-[var(--border)] bg-[var(--surface)] shadow-xl animate-in fade-in zoom-in-95 duration-100 overflow-hidden">
          {/* Workspace Switcher Header */}
          <div className="p-2.5 border-b border-[var(--border-subtle)] bg-[var(--surface-subtle)]/50">
            <label className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-[var(--text-muted)] mb-1">
              <Building className="h-3 w-3" />
              <span>Destination</span>
            </label>
            <select
              value={selectedWorkspaceId}
              onChange={(e) => {
                onChange(e.target.value, null);
                setSearchQuery('');
              }}
              className="w-full rounded-lg border border-[var(--border)] bg-[var(--surface)] px-2.5 py-1.5 text-xs font-medium text-[var(--text-primary)] focus:border-[var(--primary)] focus:outline-none transition-colors"
            >
              <option value="">📥 Unorganized (Inbox / My Saves Root)</option>
              {workspaces.map((ws) => (
                <option key={ws.id} value={ws.id}>
                  {ws.name}
                </option>
              ))}
            </select>
          </div>

          {!selectedWorkspaceId ? (
            <div className="p-4 space-y-3 text-center">
              <div className="flex justify-center">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-cyan-500/10 text-cyan-500">
                  <Layers className="h-5 w-5" />
                </div>
              </div>
              <div>
                <p className="text-xs font-semibold text-[var(--text-primary)]">
                  Unorganized (Inbox / My Saves Root)
                </p>
                <p className="mt-1 text-[11px] text-[var(--text-muted)] leading-relaxed">
                  Resources saved here remain in your personal unorganized root until you move them to a workspace.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIsOpen(false)}
                className="btn-editorial py-1.5 px-3.5"
              >
                <Check className="h-3.5 w-3.5" />
                <span>Confirm Unorganized</span>
              </button>
            </div>
          ) : (
            <>
              {/* Folder Search */}
              {folderPaths.length > 4 && (
                <div className="p-2 border-b border-[var(--border-subtle)]">
                  <div className="relative">
                    <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-[var(--text-muted)]" />
                    <input
                      type="text"
                      placeholder="Filter folders..."
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      className="w-full rounded-input border border-[var(--border)] bg-[var(--surface-well)] pl-8 pr-2.5 py-1 text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--primary)] focus:bg-[var(--surface)] focus:outline-none transition-colors"
                    />
                  </div>
                </div>
              )}

              {/* Folder Options List */}
              <div className="max-h-56 overflow-y-auto p-1.5 space-y-0.5">
                {/* 1. Workspace Root Option */}
                <button
                  type="button"
                  onClick={() => {
                    onChange(selectedWorkspaceId, null);
                    setIsOpen(false);
                  }}
                  className={`flex w-full items-center justify-between rounded-control px-2.5 py-1.5 text-xs transition-colors cursor-pointer ${
                    selectedParentNodeId === null
                      ? 'bg-[var(--primary)] text-[var(--on-primary)] font-semibold'
                      : 'text-[var(--text-primary)] hover:bg-[var(--surface-hover)]'
                  }`}
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <FolderTree
                      className={`h-3.5 w-3.5 shrink-0 ${
                        selectedParentNodeId === null ? 'text-[var(--on-primary)]' : 'text-[var(--container)]'
                      }`}
                    />
                    <span className="truncate">Root of {currentWorkspaceName} (No folder)</span>
                  </div>
                  {selectedParentNodeId === null && <Check className="h-3.5 w-3.5 shrink-0" />}
                </button>

                {/* Loading Folders State */}
                {isLoadingNodes && (
                  <div className="py-3 text-center text-xs text-[var(--text-muted)]">
                    Loading folders...
                  </div>
                )}

                {/* 2. Folders in Selected Workspace */}
                {filteredFolders.map((folder) => {
                  const isSelected = selectedParentNodeId === folder.id;
                  return (
                    <button
                      key={folder.id}
                      type="button"
                      onClick={() => {
                        onChange(selectedWorkspaceId, folder.id);
                        setIsOpen(false);
                      }}
                      className={`flex w-full items-center justify-between rounded-control px-2.5 py-1.5 text-xs transition-colors cursor-pointer ${
                        isSelected
                          ? 'bg-[var(--primary)] text-[var(--on-primary)] font-semibold'
                          : 'text-[var(--text-primary)] hover:bg-[var(--surface-hover)]'
                      }`}
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <Folder
                          className={`h-3.5 w-3.5 shrink-0 ${
                            isSelected ? 'text-[var(--on-primary)]' : 'text-[var(--container)]'
                          }`}
                        />
                        <span className="truncate">{folder.fullPath}</span>
                      </div>
                      {isSelected && <Check className="h-3.5 w-3.5 shrink-0" />}
                    </button>
                  );
                })}

                {!isLoadingNodes && folderPaths.length > 0 && filteredFolders.length === 0 && (
                  <div className="py-3 text-center text-xs text-[var(--text-muted)]">
                    No matching folders found
                  </div>
                )}
              </div>
            </>
          )}
        </div>
      )}
    </div>
  );
}
