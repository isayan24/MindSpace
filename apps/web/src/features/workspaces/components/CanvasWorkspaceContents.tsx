import { Fragment } from 'react';
import type { WorkspaceItem, NodeItem, ResourceItem } from '../../../lib/api';
import type { ResourceViewMode } from '../../resources';
import type { ViewMode } from '../../../components/ui/ViewModeSwitcher';
import { useFolderContents, useFolderTreeState, ContainerCard, CanvasFolderContents } from '../../folders';
import { ResourceCard } from '../../resources/components/cards/ResourceCard';
import { ResourceHeadlinesRow } from '../../resources/components/cards/ResourceHeadlinesRow';
import { ResourceListItem } from '../../resources/components/cards/ResourceListItem';
import { useExplorerSelection } from '../../explorer/stores/useExplorerSelectionStore';
import { Loader2, X, ExternalLink } from 'lucide-react';
import { ContainerIconBox } from '../../explorer/components/ContainerIcon';
import { Link } from '@tanstack/react-router';

export interface CanvasWorkspaceContentsProps {
  workspace: WorkspaceItem;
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

export function CanvasWorkspaceContents({
  workspace,
  viewMode,
  onSelectResource,
  onEditResource,
  onMoveResource,
  onDeleteResource,
  onRenameFolder,
  onMoveFolder,
  onDeleteFolder,
  onClose,
}: CanvasWorkspaceContentsProps) {
  const { childFolders, childResources, isLoading, totalCount } = useFolderContents(
    workspace.id,
    null,
    true
  );
  const treeState = useFolderTreeState('canvas', workspace.id);
  const { selectedResourceIds, selectedFolderIds, toggleResource, toggleFolder } =
    useExplorerSelection();

  // 1. HEADLINES VIEW (Nested Indented Sub-Table)
  if (viewMode === 'headlines') {
    return (
      <div className="relative border-l border-amber-500/15 hover:border-amber-500/25 ml-4 pl-3 py-1.5 space-y-1 bg-[var(--surface-subtle)]/25 rounded-r-md animate-in fade-in slide-in-from-top-1 duration-150 transition-colors">
        {isLoading ? (
          <div className="flex items-center gap-2 py-2 px-3 text-xs text-[var(--text-muted)] font-mono">
            <Loader2 className="h-3.5 w-3.5 animate-spin text-amber-500" />
            <span>Loading workspace contents...</span>
          </div>
        ) : childFolders.length === 0 && childResources.length === 0 ? (
          <div className="py-2 px-3 text-xs text-[var(--text-muted)] italic font-mono">
            This workspace has no root folders or resources
          </div>
        ) : (
          <div className="divide-y divide-[var(--border-subtle)]">
            {childFolders.map((child) => {
              const isChildExpanded = treeState.isExpanded(child.id);
              return (
                <Fragment key={child.id}>
                  <ContainerCard
                    node={child}
                    workspaceId={workspace.id}
                    viewMode="headlines"
                    isSelected={selectedFolderIds.has(child.id)}
                    onToggleSelect={(e) => {
                      e.stopPropagation();
                      toggleFolder(child.id, true);
                    }}
                    onRename={onRenameFolder}
                    onMove={onMoveFolder}
                    onDelete={onDeleteFolder}
                    isExpanded={isChildExpanded}
                    onToggleExpand={() => treeState.toggle(child.id)}
                  />
                  {isChildExpanded && (
                    <CanvasFolderContents
                      workspaceId={workspace.id}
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
              <ResourceHeadlinesRow
                key={resource.id}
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
            <span>Loading workspace contents...</span>
          </div>
        ) : childFolders.length === 0 && childResources.length === 0 ? (
          <div className="py-3 px-3 text-xs text-[var(--text-muted)] italic font-mono">
            This workspace has no root folders or resources
          </div>
        ) : (
          <div className="divide-y divide-[var(--border-subtle)]">
            {childFolders.map((child) => {
              const isChildExpanded = treeState.isExpanded(child.id);
              return (
                <Fragment key={child.id}>
                  <ContainerCard
                    node={child}
                    workspaceId={workspace.id}
                    viewMode="list"
                    isSelected={selectedFolderIds.has(child.id)}
                    onToggleSelect={(e) => {
                      e.stopPropagation();
                      toggleFolder(child.id, true);
                    }}
                    onRename={onRenameFolder}
                    onMove={onMoveFolder}
                    onDelete={onDeleteFolder}
                    isExpanded={isChildExpanded}
                    onToggleExpand={() => treeState.toggle(child.id)}
                  />
                  {isChildExpanded && (
                    <CanvasFolderContents
                      workspaceId={workspace.id}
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
              <ResourceListItem
                key={resource.id}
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
          <ContainerIconBox icon={workspace.icon} color={workspace.color} size="sm" className="h-6 w-6" />
          <span className="text-xs font-semibold text-[var(--text-primary)]">
            Contents of {workspace.name}
          </span>
          <span className="font-mono text-[10px] text-[var(--text-muted)] bg-[var(--surface)] border border-[var(--border)] px-1.5 py-0.2 rounded-xs">
            {totalCount} {totalCount === 1 ? 'item' : 'items'}
          </span>
        </div>

        <div className="flex items-center gap-2">
          <Link
            to="/workspaces/$workspaceId"
            params={{ workspaceId: workspace.id }}
            className="flex items-center gap-1 font-mono text-[10.5px] text-[var(--text-muted)] hover:text-[var(--text-primary)] transition-colors px-2 py-1 rounded hover:bg-[var(--surface)]"
          >
            <span>Open workspace</span>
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
          <span>Loading workspace contents...</span>
        </div>
      ) : childFolders.length === 0 && childResources.length === 0 ? (
        <div className="py-8 text-center text-xs text-[var(--text-muted)] italic font-mono">
          This workspace has no root folders or resources
        </div>
      ) : (
        <div className="space-y-4">
          {childFolders.length > 0 && (
            <div className="space-y-2">
              <span className="font-mono text-[10px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                Folders ({childFolders.length})
              </span>
              <div className="grid grid-cols-[repeat(auto-fill,minmax(240px,1fr))] gap-3">
                {childFolders.map((child) => {
                  const isChildExpanded = treeState.isExpanded(child.id);
                  return (
                    <Fragment key={child.id}>
                      <ContainerCard
                        node={child}
                        workspaceId={workspace.id}
                        viewMode="cards"
                        isSelected={selectedFolderIds.has(child.id)}
                        onToggleSelect={(e) => {
                          e.stopPropagation();
                          toggleFolder(child.id, true);
                        }}
                        onRename={onRenameFolder}
                        onMove={onMoveFolder}
                        onDelete={onDeleteFolder}
                        isExpanded={isChildExpanded}
                        onToggleExpand={() => treeState.toggle(child.id)}
                      />
                      {isChildExpanded && (
                        <CanvasFolderContents
                          workspaceId={workspace.id}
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
                  <ResourceCard
                    key={resource.id}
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
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
