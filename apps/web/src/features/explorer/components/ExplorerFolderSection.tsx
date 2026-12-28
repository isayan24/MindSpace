import { useState, useEffect, Fragment } from 'react';
import type { NodeItem, ResourceItem } from '../../../lib/api';
import { Folder, ChevronRight } from 'lucide-react';
import {
  ContainerCard,
  CanvasFolderContents,
  useFolderTreeState,
  useReorderFolders,
} from '../../folders';
import { useExplorerModals } from '../context/ExplorerModalContext';
import type { ResourceViewMode } from '../../resources';
import type { ViewMode } from '../../../components/ui/ViewModeSwitcher';
import {
  useExplorerSelection,
  type OrderedSelectionItem,
} from '../stores/useExplorerSelectionStore';
import { useNavigate } from '@tanstack/react-router';

export interface ExplorerFolderSectionProps {
  workspaceId: string;
  folders: NodeItem[];
  viewMode?: ResourceViewMode | ViewMode;
  parentNodeId?: string | null;
  allOrderedItems?: OrderedSelectionItem[];
  onSelectResource?: (resource: ResourceItem) => void;
  onEditResource?: (resource: ResourceItem) => void;
  onMoveResource?: (resource: ResourceItem) => void;
  onDeleteResource?: (resource: ResourceItem) => void;
}

export function ExplorerFolderSection({
  workspaceId,
  folders,
  viewMode = 'cards',
  parentNodeId = null,
  allOrderedItems,
  onSelectResource,
  onEditResource,
  onMoveResource,
  onDeleteResource,
}: ExplorerFolderSectionProps) {
  const navigate = useNavigate();
  const [isCollapsed, setIsCollapsed] = useState(false);
  const [items, setItems] = useState<NodeItem[]>(folders);
  const modals = useExplorerModals();
  const { openRenameFolder, openMoveFolder, openDeleteFolder } = modals;
  const treeState = useFolderTreeState('canvas', workspaceId);
  const { reorder } = useReorderFolders(workspaceId, parentNodeId);

  const {
    isFolderSelected,
    toggleFolder,
    selectRange,
    hasSelection,
    clearSelection,
  } = useExplorerSelection();

  const handleFolderClick = (folder: NodeItem, e?: React.MouseEvent) => {
    if (e?.metaKey || e?.ctrlKey) {
      toggleFolder(folder.id, true);
      return;
    }
    if (e?.shiftKey && allOrderedItems) {
      selectRange(folder.id, 'folder', allOrderedItems);
      return;
    }
    if (hasSelection) {
      clearSelection();
    }
    navigate({
      to: '/workspaces/$workspaceId/nodes/$nodeId',
      params: { workspaceId, nodeId: folder.id },
    });
  };

  const handleReorder = (draggedIds: string[], targetId: string, position: 'before' | 'after') => {
    const reordered = reorder(draggedIds, targetId, position, items);
    if (reordered) {
      setItems(reordered);
    }
  };

  // Sync local items whenever the underlying folders prop changes from server or cache
  useEffect(() => {
    setItems(folders);
  }, [folders]);

  if (folders.length === 0) return null;

  const resolvedEditResource = onEditResource || modals.openEditResource;
  const resolvedMoveResource = onMoveResource || modals.openMoveResource;
  const resolvedDeleteResource = onDeleteResource || modals.openDeleteResource;

  return (
    <section className="space-y-2">
      {/* Section Header */}
      <div className="flex items-center justify-between">
        <button
          type="button"
          onClick={() => setIsCollapsed(!isCollapsed)}
          className="flex items-center gap-2 text-[11px] font-bold uppercase tracking-wider text-[var(--text-muted)] hover:text-[var(--text-primary)] transition-colors cursor-pointer"
        >
          <ChevronRight
            className={`h-3.5 w-3.5 transition-transform duration-150 ${
              isCollapsed ? '' : 'rotate-90'
            }`}
          />
          <div className="flex items-center gap-1.5">
            <Folder className="h-3.5 w-3.5 text-amber-500" />
            <span>Folders</span>
            <span className="font-mono rounded-full bg-[var(--surface-subtle)] border border-[var(--border)] px-1.5 py-0.2 text-[10px] font-semibold text-[var(--text-muted)]">
              {items.length}
            </span>
          </div>
        </button>
      </div>

      {/* Folders Grid / List / Headlines */}
      {!isCollapsed && (
        <div className="w-full">
          {viewMode === 'headlines' ? (
            <div className="w-full divide-y divide-[var(--border-subtle)] border border-[var(--border)] rounded-lg bg-[var(--surface)] overflow-hidden shadow-xs">
              {items.map((folder) => {
                const isExpanded = treeState.isExpanded(folder.id);
                return (
                  <div key={folder.id} className="flex flex-col">
                    <ContainerCard
                      node={folder}
                      workspaceId={workspaceId}
                      viewMode="headlines"
                      isSelected={isFolderSelected(folder.id)}
                      onToggleSelect={() => toggleFolder(folder.id, true)}
                      onClick={handleFolderClick}
                      onRename={openRenameFolder}
                      onMove={openMoveFolder}
                      onDelete={openDeleteFolder}
                      onReorder={handleReorder}
                      isExpanded={isExpanded}
                      onToggleExpand={() => treeState.toggle(folder.id)}
                    />
                    {isExpanded && (
                      <CanvasFolderContents
                        workspaceId={workspaceId}
                        folder={folder}
                        viewMode="headlines"
                        onSelectResource={onSelectResource}
                        onEditResource={resolvedEditResource}
                        onMoveResource={resolvedMoveResource}
                        onDeleteResource={resolvedDeleteResource}
                        onRenameFolder={openRenameFolder}
                        onMoveFolder={openMoveFolder}
                        onDeleteFolder={openDeleteFolder}
                      />
                    )}
                  </div>
                );
              })}
            </div>
          ) : viewMode === 'list' ? (
            <div className="w-full divide-y divide-[var(--border-subtle)] border border-[var(--border)] rounded-lg bg-[var(--surface)] overflow-hidden shadow-xs">
              {items.map((folder) => {
                const isExpanded = treeState.isExpanded(folder.id);
                return (
                  <div key={folder.id} className="flex flex-col">
                    <ContainerCard
                      node={folder}
                      workspaceId={workspaceId}
                      viewMode="list"
                      isSelected={isFolderSelected(folder.id)}
                      onToggleSelect={() => toggleFolder(folder.id, true)}
                      onClick={handleFolderClick}
                      onRename={openRenameFolder}
                      onMove={openMoveFolder}
                      onDelete={openDeleteFolder}
                      onReorder={handleReorder}
                      isExpanded={isExpanded}
                      onToggleExpand={() => treeState.toggle(folder.id)}
                    />
                    {isExpanded && (
                      <CanvasFolderContents
                        workspaceId={workspaceId}
                        folder={folder}
                        viewMode="list"
                        onSelectResource={onSelectResource}
                        onEditResource={resolvedEditResource}
                        onMoveResource={resolvedMoveResource}
                        onDeleteResource={resolvedDeleteResource}
                        onRenameFolder={openRenameFolder}
                        onMoveFolder={openMoveFolder}
                        onDeleteFolder={openDeleteFolder}
                      />
                    )}
                  </div>
                );
              })}
            </div>
          ) : (
            <div
              className={
                viewMode === 'document'
                  ? 'space-y-2.5 w-full'
                  : 'grid grid-cols-[repeat(auto-fill,minmax(260px,1fr))] gap-3.5 w-full'
              }
            >
              {items.map((folder) => {
                const isExpanded = treeState.isExpanded(folder.id);
                return (
                  <Fragment key={folder.id}>
                    <ContainerCard
                      node={folder}
                      workspaceId={workspaceId}
                      viewMode={viewMode === 'cards' ? 'cards' : viewMode}
                      isSelected={isFolderSelected(folder.id)}
                      onToggleSelect={() => toggleFolder(folder.id, true)}
                      onClick={handleFolderClick}
                      onRename={openRenameFolder}
                      onMove={openMoveFolder}
                      onDelete={openDeleteFolder}
                      onReorder={handleReorder}
                      isExpanded={isExpanded}
                      onToggleExpand={() => treeState.toggle(folder.id)}
                    />
                    {isExpanded && (
                      <CanvasFolderContents
                        workspaceId={workspaceId}
                        folder={folder}
                        viewMode={viewMode === 'cards' ? 'cards' : viewMode}
                        onSelectResource={onSelectResource}
                        onEditResource={resolvedEditResource}
                        onMoveResource={resolvedMoveResource}
                        onDeleteResource={resolvedDeleteResource}
                        onRenameFolder={openRenameFolder}
                        onMoveFolder={openMoveFolder}
                        onDeleteFolder={openDeleteFolder}
                      />
                    )}
                  </Fragment>
                );
              })}
            </div>
          )}
        </div>
      )}
    </section>
  );
}
