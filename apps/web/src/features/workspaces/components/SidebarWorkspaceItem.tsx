import React, { useState, useRef, useEffect } from 'react';
import { Link, useNavigate } from '@tanstack/react-router';
import {
  ChevronRight,
  MoreVertical,
  Pencil,
  Trash2,
  Loader2,
  Sparkles,
  Palette,
} from 'lucide-react';
import { ContainerIcon } from '../../explorer/components/ContainerIcon';
import type { WorkspaceItem, NodeItem, ResourceItem } from '../../../lib/api';
import { useFolderContents, useFolderTreeState, useReorderFolders } from '../../folders';
import { useReorderResources } from '../../resources';
import { SortableSidebarFolderItem } from '../../navigation/components/SortableSidebarFolderItem';
import { SortableSidebarResourceItem } from '../../navigation/components/SortableSidebarResourceItem';
import { useExplorerModals } from '../../explorer/context/ExplorerModalContext';
import {
  DndContext,
  closestCenter,
  KeyboardSensor,
  PointerSensor,
  useSensor,
  useSensors,
  type DragEndEvent,
} from '@dnd-kit/core';
import {
  SortableContext,
  sortableKeyboardCoordinates,
  verticalListSortingStrategy,
  arrayMove,
} from '@dnd-kit/sortable';

export interface SidebarWorkspaceItemProps {
  workspace: WorkspaceItem;
  isActive: boolean;
  isMenuOpen: boolean;
  isDragOver?: boolean;
  onToggleMenu: (workspaceId: string | null) => void;
  onEditWorkspace: (workspace: WorkspaceItem) => void;
  onDeleteWorkspace: (workspace: WorkspaceItem) => void;
  onDragOverWorkspace?: (e: React.DragEvent, workspaceId: string) => void;
  onDragLeaveWorkspace?: (e: React.DragEvent, workspaceId: string) => void;
  onDropOnWorkspace?: (e: React.DragEvent, workspaceId: string) => void;
  activeResourceId?: string | null;
  onSelectResource?: (resource: ResourceItem) => void;
}

export function SidebarWorkspaceItem({
  workspace,
  isActive,
  isMenuOpen,
  isDragOver = false,
  onToggleMenu,
  onEditWorkspace,
  onDeleteWorkspace,
  onDragOverWorkspace,
  onDragLeaveWorkspace,
  onDropOnWorkspace,
  activeResourceId,
  onSelectResource,
}: SidebarWorkspaceItemProps) {
  const navigate = useNavigate();
  const modals = useExplorerModals();
  const treeState = useFolderTreeState('sidebar', 'global');
  const workspaceTreeState = useFolderTreeState('sidebar', workspace.id);
  const isExpanded = treeState.isExpanded(workspace.id);

  // Lazy-load root folders and root resources for this workspace
  const {
    childFolders,
    childResources,
    isLoading,
  } = useFolderContents(workspace.id, null, isExpanded);

  const [activeMenuFolderId, setActiveMenuFolderId] = useState<string | null>(null);
  const [activeMenuResourceId, setActiveMenuResourceId] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const menuRef = useRef<HTMLDivElement | null>(null);

  const { reorder: reorderFolders } = useReorderFolders(workspace.id, null);
  const { reorder: reorderResources } = useReorderResources(workspace.id, null);

  const [localFolders, setLocalFolders] = useState<NodeItem[]>(childFolders);
  const [localResources, setLocalResources] = useState<ResourceItem[]>(childResources);

  useEffect(() => {
    setLocalFolders((prev) => {
      if (prev === childFolders) return prev;
      if (
        prev.length === childFolders.length &&
        prev.every((item, i) => {
          const next = childFolders[i];
          if (!next) return false;
          return (
            item.id === next.id &&
            item.name === next.name &&
            item.icon === next.icon &&
            item.color === next.color &&
            Number(item.sortOrder) === Number(next.sortOrder) &&
            item._count?.children === next._count?.children &&
            item._count?.resources === next._count?.resources
          );
        })
      ) {
        return prev;
      }
      return childFolders;
    });
  }, [childFolders]);

  useEffect(() => {
    setLocalResources((prev) => {
      if (prev === childResources) return prev;
      if (
        prev.length === childResources.length &&
        prev.every((item, i) => {
          const next = childResources[i];
          if (!next) return false;
          return (
            item.id === next.id &&
            item.title === next.title &&
            item.url === next.url &&
            item.type === next.type &&
            Number(item.sortOrder) === Number(next.sortOrder) &&
            item.updatedAt === next.updatedAt
          );
        })
      ) {
        return prev;
      }
      return childResources;
    });
  }, [childResources]);

  const sensors = useSensors(
    useSensor(PointerSensor, {
      activationConstraint: {
        distance: 6,
      },
    }),
    useSensor(KeyboardSensor, {
      coordinateGetter: sortableKeyboardCoordinates,
    })
  );

  // Close workspace, folder, and resource menus on outside click
  useEffect(() => {
    if (!isMenuOpen && !activeMenuFolderId && !activeMenuResourceId) return;
    function handleClickOutside(e: MouseEvent) {
      const target = e.target as HTMLElement | null;
      if (isMenuOpen && menuRef.current && !menuRef.current.contains(target)) {
        onToggleMenu(null);
      }
      if (!target?.closest?.('[data-menu-container]')) {
        setActiveMenuFolderId(null);
        setActiveMenuResourceId(null);
      }
    }
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [isMenuOpen, activeMenuFolderId, activeMenuResourceId, onToggleMenu]);

  const handleOpenFolder = (folder: NodeItem) => {
    navigate({
      to: '/workspaces/$workspaceId/nodes/$nodeId',
      params: { workspaceId: workspace.id, nodeId: folder.id },
    });
  };

  const handleDefaultSelectResource = (res: ResourceItem) => {
    if (onSelectResource) {
      onSelectResource(res);
      return;
    }
    if (res.type === 'URL' && res.url) {
      window.open(res.url, '_blank');
    } else {
      navigate({
        to: '/workspaces/$workspaceId',
        params: { workspaceId: workspace.id },
        search: { preview: res.id },
      });
    }
  };

  const handleDragEnd = (event: DragEndEvent) => {
    const { active, over } = event;
    if (!over || active.id === over.id) return;

    const activeIdStr = String(active.id);
    const overIdStr = String(over.id);

    // 1. Folder reordering
    const oldFolderIndex = localFolders.findIndex((f) => f.id === activeIdStr);
    const newFolderIndex = localFolders.findIndex((f) => f.id === overIdStr);
    if (oldFolderIndex !== -1 && newFolderIndex !== -1) {
      const reordered = arrayMove(localFolders, oldFolderIndex, newFolderIndex);
      setLocalFolders(reordered);
      reorderFolders(activeIdStr, overIdStr, localFolders);
      return;
    }

    // 2. Resource reordering
    const oldResIndex = localResources.findIndex((r) => r.id === activeIdStr);
    const newResIndex = localResources.findIndex((r) => r.id === overIdStr);
    if (oldResIndex !== -1 && newResIndex !== -1) {
      const reordered = arrayMove(localResources, oldResIndex, newResIndex);
      setLocalResources(reordered);
      reorderResources(activeIdStr, overIdStr, localResources);
    }
  };

  const folderIds = localFolders.map((f) => f.id);
  const resourceIds = localResources.map((r) => r.id);

  return (
    <div className="flex flex-col w-full">
      {/* Workspace Header Row */}
      <div
        onDragOver={(e) => onDragOverWorkspace?.(e, workspace.id)}
        onDragLeave={(e) => onDragLeaveWorkspace?.(e, workspace.id)}
        onDrop={(e) => onDropOnWorkspace?.(e, workspace.id)}
        className={`group relative flex items-center justify-between rounded-md px-1.5 py-1 transition-all ${
          isDragOver
            ? 'border border-dashed border-[var(--primary)] bg-[var(--primary-soft)]'
            : isActive
            ? 'bg-[var(--surface-subtle)] text-[var(--text-primary)] font-semibold border border-[var(--border)]'
            : 'text-[var(--text-secondary)] hover:bg-[var(--surface-hover)] hover:text-[var(--text-primary)] font-medium border border-transparent'
        }`}
      >
        <div className="flex min-w-0 flex-1 items-center gap-1">
          {/* Chevron Expand/Collapse Button */}
          <button
            type="button"
            onClick={(e) => {
              e.preventDefault();
              e.stopPropagation();
              treeState.toggle(workspace.id);
            }}
            title={isExpanded ? 'Collapse workspace' : 'Expand workspace'}
            className="flex h-4 w-4 shrink-0 items-center justify-center rounded hover:bg-[var(--surface-hover)] text-[var(--text-muted)] hover:text-[var(--text-primary)] transition-colors cursor-pointer"
          >
            <ChevronRight
              className={`h-3 w-3 transition-transform duration-150 ${
                isExpanded ? 'rotate-90 text-[var(--text-primary)]' : ''
              }`}
            />
          </button>

          {/* Workspace Link */}
          <Link
            to="/workspaces/$workspaceId"
            params={{ workspaceId: workspace.id }}
            className="flex min-w-0 flex-1 items-center gap-1.5 cursor-pointer py-0.5"
          >
            <ContainerIcon
              icon={workspace.icon}
              color={workspace.color}
              className="h-3.5 w-3.5 shrink-0"
            />
            <span className="truncate text-xs">{workspace.name}</span>
          </Link>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          <span className="font-mono text-[10px] text-[var(--text-muted)]">
            {workspace._count?.resources ?? 0}
          </span>

          <div ref={menuRef} className="relative">
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onToggleMenu(isMenuOpen ? null : workspace.id);
              }}
              aria-label={`Options for ${workspace.name}`}
              className={`rounded-xs p-0.5 transition-opacity cursor-pointer ${
                isMenuOpen
                  ? 'opacity-100 text-[var(--text-primary)]'
                  : 'opacity-0 group-hover:opacity-100 text-[var(--text-muted)] hover:text-[var(--text-primary)]'
              }`}
            >
              <MoreVertical className="h-3 w-3" />
            </button>

            {isMenuOpen && (
              <div
                className="absolute right-0 top-6 z-40 w-36 rounded-md border border-[var(--border)] bg-[var(--surface)] p-1 shadow-md animate-in fade-in duration-100"
              >
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onToggleMenu(null);
                    navigate({
                      to: '/workspaces/$workspaceId/scratchpad',
                      params: { workspaceId: workspace.id },
                    });
                  }}
                  className="flex w-full items-center gap-1.5 rounded-xs px-2 py-1 text-xs text-[var(--text-secondary)] hover:bg-[var(--surface-hover)] hover:text-amber-500 transition-colors cursor-pointer"
                >
                  <Sparkles className="h-3 w-3 text-amber-500" />
                  <span>Whiteboard</span>
                </button>
                <div className="my-1 border-t border-[var(--border-subtle)]" />
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onToggleMenu(null);
                    modals.openCustomizeWorkspace(workspace);
                  }}
                  className="flex w-full items-center gap-1.5 rounded-xs px-2 py-1 text-xs text-[var(--text-secondary)] hover:bg-[var(--surface-hover)] hover:text-[var(--text-primary)] transition-colors cursor-pointer"
                >
                  <Palette className="h-3 w-3" />
                  <span>Customize</span>
                </button>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onToggleMenu(null);
                    onEditWorkspace(workspace);
                  }}
                  className="flex w-full items-center gap-1.5 rounded-xs px-2 py-1 text-xs text-[var(--text-secondary)] hover:bg-[var(--surface-hover)] hover:text-[var(--text-primary)] transition-colors cursor-pointer"
                >
                  <Pencil className="h-3 w-3" />
                  <span>Rename</span>
                </button>
                <div className="my-1 border-t border-[var(--border-subtle)]" />
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onToggleMenu(null);
                    onDeleteWorkspace(workspace);
                  }}
                  className="flex w-full items-center gap-1.5 rounded-xs px-2 py-1 text-xs text-red-500 hover:bg-red-500/10 transition-colors cursor-pointer"
                >
                  <Trash2 className="h-3 w-3" />
                  <span>Delete</span>
                </button>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Nested Branch when expanded */}
      {isExpanded && (
        <div className="relative ml-2.5 pl-2.5 border-l border-[var(--border-subtle)] space-y-0.5 mt-0.5 mb-1 animate-in fade-in slide-in-from-top-1 duration-150">
          {isLoading ? (
            <div className="flex items-center gap-2 py-1 px-2 text-[10.5px] text-[var(--text-muted)]">
              <Loader2 className="h-3 w-3 animate-spin text-amber-500" />
              <span>Loading...</span>
            </div>
          ) : localFolders.length === 0 && localResources.length === 0 ? (
            <div className="px-2 py-1 text-[10.5px] text-[var(--text-muted)] italic font-mono">
              Empty workspace
            </div>
          ) : (
            <DndContext
              sensors={sensors}
              collisionDetection={closestCenter}
              onDragEnd={handleDragEnd}
            >
              {/* Root Folders inside this Workspace */}
              {localFolders.length > 0 && (
                <SortableContext items={folderIds} strategy={verticalListSortingStrategy}>
                  {localFolders.map((folder) => {
                    const childCount =
                      (folder._count?.children ?? 0) + (folder._count?.resources ?? 0);
                    return (
                      <SortableSidebarFolderItem
                        key={folder.id}
                        folder={folder}
                        childCount={childCount}
                        workspaceId={workspace.id}
                        isFolderMenuOpen={activeMenuFolderId === folder.id}
                        isDropTarget={false}
                        onOpenFolder={handleOpenFolder}
                        setActiveMenuFolderId={setActiveMenuFolderId}
                        handleRenameFolder={modals.openRenameFolder}
                        handleMoveFolder={modals.openMoveFolder}
                        handleDeleteFolder={modals.openDeleteFolder}
                        depth={1}
                        treeState={workspaceTreeState}
                        activeResourceId={activeResourceId}
                        activeMenuFolderId={activeMenuFolderId}
                        activeMenuResourceId={activeMenuResourceId}
                        setActiveMenuResourceId={setActiveMenuResourceId}
                        copiedId={copiedId}
                        setCopiedId={setCopiedId}
                        onSelectResource={onSelectResource || handleDefaultSelectResource}
                        onEditResource={modals.openEditResource}
                        onMoveResource={modals.openMoveResource}
                        onDeleteResource={modals.openDeleteResource}
                      />
                    );
                  })}
                </SortableContext>
              )}

              {/* Root Resources inside this Workspace */}
              {localResources.length > 0 && (
                <SortableContext items={resourceIds} strategy={verticalListSortingStrategy}>
                  {localResources.map((res) => (
                    <SortableSidebarResourceItem
                      key={res.id}
                      resource={res}
                      isSelected={activeResourceId === res.id}
                      isMenuOpen={activeMenuResourceId === res.id}
                      onSelectResource={onSelectResource || handleDefaultSelectResource}
                      setActiveMenuResourceId={setActiveMenuResourceId}
                      onEditResource={modals.openEditResource}
                      onMoveResource={modals.openMoveResource}
                      onDeleteResource={modals.openDeleteResource}
                      copiedId={copiedId}
                      setCopiedId={setCopiedId}
                    />
                  ))}
                </SortableContext>
              )}
            </DndContext>
          )}
        </div>
      )}
    </div>
  );
}
