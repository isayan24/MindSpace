import { Fragment } from 'react';
import type { NodeItem, ResourceItem } from '../../../lib/api';
import type { ResourceViewMode } from '../../resources';
import type { ViewMode } from '../../../components/ui/ViewModeSwitcher';
import { useFolderContents } from '../hooks/useFolderContents';
import { useFolderTreeState } from '../hooks/useFolderTreeState';
import { useReorderFolders } from '../hooks/useReorderFolders';
import { ContainerCard } from './ContainerCard';
import { ResourceCard } from '../../resources/components/cards/ResourceCard';
import { ResourceHeadlinesRow } from '../../resources/components/cards/ResourceHeadlinesRow';
import { ResourceListItem } from '../../resources/components/cards/ResourceListItem';
import { ResourceDropTarget } from '../../resources/components/cards/ResourceDropTarget';
import { useReorderResources } from '../../resources/hooks/useReorderResources';
import { useExplorerSelection } from '../../explorer/stores/useExplorerSelectionStore';
import { useExplorerModals } from '../../explorer/context/ExplorerModalContext';
import { Loader2, Folder, X, ExternalLink } from 'lucide-react';
import { Link } from '@tanstack/react-router';

export interface CanvasFolderContentsProps {
  workspaceId: string;
  folder: NodeItem;
  viewMode: ResourceViewMode | ViewMode | 'cards';
  onSelectResource?: (resource: ResourceItem) => void;
  onEditResource?: (resource: ResourceItem) => void;
  onMoveResource?: (resource: ResourceItem) => void;
  onDeleteResource?: (resource: ResourceItem) => void;
  onRenameFolder?: (node: NodeItem) => void;
  onMoveFolder?: (node: NodeItem) => void;
  onDeleteFolder?: (node: NodeItem) => void;
  onClose?: () => void;
}

export function CanvasFolderContents({
  workspaceId,
  folder,
  viewMode,
  onSelectResource,
  onEditResource,
  onMoveResource,
  onDeleteResource,
  onRenameFolder,
  onMoveFolder,
  onDeleteFolder,
  onClose,
}: CanvasFolderContentsProps) {
  const { childFolders, childResources, isLoading, totalCount } = useFolderContents(
    folder.workspaceId || workspaceId,
    folder.id,
    true
  );
  const effectiveWorkspaceId = folder.workspaceId || workspaceId;
  const treeState = useFolderTreeState('canvas', effectiveWorkspaceId);
  const { selectedResourceIds, selectedFolderIds, toggleResource, toggleFolder } =
    useExplorerSelection();
  const { openCreateGroupFolder } = useExplorerModals();
  const { reorder: reorderResources } = useReorderResources(effectiveWorkspaceId, folder.id);
  const { reorder: reorderFolders } = useReorderFolders(effectiveWorkspaceId, folder.id);

  const handleReorderResources = (
    draggedIds: string[],
    targetId: string,
    position: 'before' | 'after',
  ) => {
    reorderResources(draggedIds, targetId, position, childResources);
  };

  const handleReorderFolders = (
    draggedIds: string[],
    targetId: string,
    position: 'before' | 'after',
  ) => {
    reorderFolders(draggedIds, targetId, position, childFolders);
  };

  const handleGroupResources = (draggedResourceIds: string[], targetResource: ResourceItem) => {
    const draggedItems = childResources.filter((r) => draggedResourceIds.includes(r.id));
    const toGroup = draggedItems.some((r) => r.id === targetResource.id)
      ? draggedItems
      : [...draggedItems, targetResource];
    if (toGroup.length >= 2) {
      openCreateGroupFolder(toGroup);
    }
  };

  // 1. HEADLINES VIEW (Nested Indented Sub-Table)
  if (viewMode === 'headlines') {
    return (
      <div className="relative border-l border-amber-500/15 hover:border-amber-500/25 ml-4 pl-3 py-1.5 space-y-1 bg-[var(--surface-subtle)]/25 rounded-r-md animate-in fade-in slide-in-from-top-1 duration-150 transition-colors">
        {isLoading ? (
          <div className="flex items-center gap-2 py-2 px-3 text-xs text-[var(--text-muted)] font-mono">
            <Loader2 className="h-3.5 w-3.5 animate-spin text-amber-500" />
            <span>Loading contents...</span>
          </div>
        ) : childFolders.length === 0 && childResources.length === 0 ? (
          <div className="py-2 px-3 text-xs text-[var(--text-muted)] italic font-mono">
            This folder is empty
          </div>
        ) : (
          <div className="divide-y divide-[var(--border-subtle)]">
            {childFolders.map((child) => {
              const isChildExpanded = treeState.isExpanded(child.id);
              return (
                <Fragment key={child.id}>
                  <ContainerCard
                    node={child}
                    workspaceId={workspaceId}
                    viewMode="headlines"
                    isSelected={selectedFolderIds.has(child.id)}
                    onToggleSelect={(e) => {
                      e.stopPropagation();
                      toggleFolder(child.id, true);
                    }}
                    onRename={onRenameFolder}
                    onMove={onMoveFolder}
                    onDelete={onDeleteFolder}
                    onReorder={handleReorderFolders}
                    isExpanded={isChildExpanded}
                    onToggleExpand={() => treeState.toggle(child.id)}
                  />
                  {isChildExpanded && (
                    <CanvasFolderContents
                      workspaceId={workspaceId}
                      folder={child}
                      viewMode="headlines"
                      onSelectResource={onSelectResource}
                      onEditResource={onEditResource}
                      onMoveResource={onMoveResource}
                      onDeleteResource={onDeleteResource}
                      onRenameFolder={onRenameFolder}
                      onMoveFolder={onMoveFolder}
                      onDeleteFolder={onDeleteFolder}
                      onClose={() => treeState.collapse(child.id)}
                    />
                  )}
                </Fragment>
              );
            })}
            {childResources.map((resource) => (
              <ResourceDropTarget
                key={resource.id}
                resource={resource}
                onReorder={handleReorderResources}
                onGroup={handleGroupResources}
              >
                <ResourceHeadlinesRow
                  resource={resource}
                  isSelected={selectedResourceIds.has(resource.id)}
                  onToggleSelect={(e) => {
                    e.stopPropagation();
                    toggleResource(resource.id, true);
                  }}
                  onClick={onSelectResource}
                  onEdit={onEditResource}
                  onMove={onMoveResource}
                  onDelete={onDeleteResource}
                />
              </ResourceDropTarget>
            ))}
          </div>
        )}
      </div>
    );
  }

  // 2. LIST VIEW (Nested Indented Sub-List)
  if (viewMode === 'list') {
    return (
      <div className="relative border-l border-amber-500/15 hover:border-amber-500/25 ml-4 pl-3.5 py-2 space-y-1.5 bg-[var(--surface-subtle)]/25 rounded-r-md animate-in fade-in slide-in-from-top-1 duration-150 transition-colors">
        {isLoading ? (
          <div className="flex items-center gap-2 py-3 px-3 text-xs text-[var(--text-muted)] font-mono">
            <Loader2 className="h-3.5 w-3.5 animate-spin text-amber-500" />
            <span>Loading contents...</span>
          </div>
        ) : childFolders.length === 0 && childResources.length === 0 ? (
          <div className="py-3 px-3 text-xs text-[var(--text-muted)] italic font-mono">
            This folder is empty
          </div>
        ) : (
          <div className="divide-y divide-[var(--border-subtle)]">
            {childFolders.map((child) => {
              const isChildExpanded = treeState.isExpanded(child.id);
              return (
                <Fragment key={child.id}>
                  <ContainerCard
                    node={child}
                    workspaceId={workspaceId}
                    viewMode="list"
                    isSelected={selectedFolderIds.has(child.id)}
                    onToggleSelect={(e) => {
                      e.stopPropagation();
                      toggleFolder(child.id, true);
                    }}
                    onRename={onRenameFolder}
                    onMove={onMoveFolder}
                    onDelete={onDeleteFolder}
                    onReorder={handleReorderFolders}
                    isExpanded={isChildExpanded}
                    onToggleExpand={() => treeState.toggle(child.id)}
                  />
                  {isChildExpanded && (
                    <CanvasFolderContents
                      workspaceId={workspaceId}
                      folder={child}
                      viewMode="list"
                      onSelectResource={onSelectResource}
                      onEditResource={onEditResource}
                      onMoveResource={onMoveResource}
                      onDeleteResource={onDeleteResource}
                      onRenameFolder={onRenameFolder}
                      onMoveFolder={onMoveFolder}
                      onDeleteFolder={onDeleteFolder}
                      onClose={() => treeState.collapse(child.id)}
                    />
                  )}
                </Fragment>
              );
            })}
            {childResources.map((resource) => (
              <ResourceDropTarget
                key={resource.id}
                resource={resource}
                onReorder={handleReorderResources}
                onGroup={handleGroupResources}
              >
                <ResourceListItem
                  resource={resource}
                  isSelected={selectedResourceIds.has(resource.id)}
                  onToggleSelect={(e) => {
                    e.stopPropagation();
                    toggleResource(resource.id, true);
                  }}
                  onClick={onSelectResource}
                  onEdit={onEditResource}
                  onMove={onMoveResource}
                  onDelete={onDeleteResource}
                />
              </ResourceDropTarget>
            ))}
          </div>
        )}
      </div>
    );
  }

  // 3. CARDS / GRID VIEW (Full-Width Col-Span-Full Drawer)
  return (
    <div className="col-span-full border border-amber-500/15 rounded-xl bg-[var(--surface-subtle)]/40 p-4 shadow-sm animate-in fade-in slide-in-from-top-2 duration-200">
      {/* Drawer Header */}
      <div className="flex items-center justify-between pb-3 mb-3 border-b border-[var(--border-subtle)]">
        <div className="flex items-center gap-2.5">
          <div className="flex h-6 w-6 items-center justify-center rounded bg-amber-500/10 text-amber-500 border border-amber-500/20">
            <Folder className="h-3.5 w-3.5 fill-amber-500/25" />
          </div>
          <span className="text-xs font-semibold text-[var(--text-primary)]">
            Contents of {folder.name}
          </span>
          <span className="font-mono text-[10px] text-[var(--text-muted)] bg-[var(--surface)] border border-[var(--border)] px-1.5 py-0.2 rounded-xs">
            {totalCount} {totalCount === 1 ? 'item' : 'items'}
          </span>
        </div>

        <div className="flex items-center gap-2">
          <Link
            to="/workspaces/$workspaceId/nodes/$nodeId"
            params={{ workspaceId, nodeId: folder.id }}
            className="flex items-center gap-1 font-mono text-[10.5px] text-[var(--text-muted)] hover:text-[var(--text-primary)] transition-colors px-2 py-1 rounded hover:bg-[var(--surface)]"
          >
            <span>Open folder</span>
            <ExternalLink className="h-3 w-3" />
          </Link>

          {onClose && (
            <button
              type="button"
              onClick={onClose}
              title="Collapse drawer"
              className="flex h-6 w-6 items-center justify-center rounded text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--surface)] transition-colors cursor-pointer"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* Drawer Body */}
      {isLoading ? (
        <div className="flex items-center justify-center py-8 text-xs text-[var(--text-muted)] font-mono gap-2">
          <Loader2 className="h-4 w-4 animate-spin text-amber-500" />
          <span>Loading folder contents...</span>
        </div>
      ) : childFolders.length === 0 && childResources.length === 0 ? (
        <div className="py-8 text-center text-xs text-[var(--text-muted)] italic font-mono">
          This folder is empty
        </div>
      ) : (
        <div className="space-y-4">
          {childFolders.length > 0 && (
            <div className="space-y-2">
              <span className="font-mono text-[10px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                Sub-folders ({childFolders.length})
              </span>
              <div className="grid grid-cols-[repeat(auto-fill,minmax(240px,1fr))] gap-3">
                {childFolders.map((child) => {
                  const isChildExpanded = treeState.isExpanded(child.id);
                  return (
                    <Fragment key={child.id}>
                      <ContainerCard
                        node={child}
                        workspaceId={workspaceId}
                        viewMode="cards"
                        isSelected={selectedFolderIds.has(child.id)}
                        onToggleSelect={(e) => {
                          e.stopPropagation();
                          toggleFolder(child.id, true);
                        }}
                        onRename={onRenameFolder}
                        onMove={onMoveFolder}
                        onDelete={onDeleteFolder}
                        onReorder={handleReorderFolders}
                        isExpanded={isChildExpanded}
                        onToggleExpand={() => treeState.toggle(child.id)}
                      />
                      {isChildExpanded && (
                        <CanvasFolderContents
                          workspaceId={workspaceId}
                          folder={child}
                          viewMode="cards"
                          onSelectResource={onSelectResource}
                          onEditResource={onEditResource}
                          onMoveResource={onMoveResource}
                          onDeleteResource={onDeleteResource}
                          onRenameFolder={onRenameFolder}
                          onMoveFolder={onMoveFolder}
                          onDeleteFolder={onDeleteFolder}
                          onClose={() => treeState.collapse(child.id)}
                        />
                      )}
                    </Fragment>
                  );
                })}
              </div>
            </div>
          )}

          {childResources.length > 0 && (
            <div className="space-y-2">
              <span className="font-mono text-[10px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                Resources ({childResources.length})
              </span>
              <div className="grid grid-cols-[repeat(auto-fill,minmax(260px,1fr))] gap-3.5">
                {childResources.map((resource) => (
                  <ResourceDropTarget
                    key={resource.id}
                    resource={resource}
                    onReorder={handleReorderResources}
                    onGroup={handleGroupResources}
                  >
                    <ResourceCard
                      resource={resource}
                      viewMode="cards"
                      isSelected={selectedResourceIds.has(resource.id)}
                      onToggleSelect={(e) => {
                        e.stopPropagation();
                        toggleResource(resource.id, true);
                      }}
                      onClick={onSelectResource}
                      onEdit={onEditResource}
                      onMove={onMoveResource}
                      onDelete={onDeleteResource}
                    />
                  </ResourceDropTarget>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
