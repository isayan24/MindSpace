import React, { useState, useRef, useEffect } from 'react';
import { useSortable } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import {
  Eye,
  ArrowRight,
  MoreVertical,
  Pencil,
  Trash2,
  FolderInput,
  ChevronRight,
  Loader2,
  Palette,
} from 'lucide-react';
import type { NodeItem, ResourceItem } from '../../../lib/api';
import type { WorkspaceTab } from '../../browser/types';
import { useFolderContents } from '../../folders/hooks/useFolderContents';
import type { useFolderTreeState } from '../../folders/hooks/useFolderTreeState';
import { SortableSidebarResourceItem } from './SortableSidebarResourceItem';
import {
  useOptimisticMove,
  decodeBatchDragData,
  MINDSPACE_BATCH_MIME,
  ContainerIcon,
  useExplorerModals,
} from '../../explorer';

export interface SortableSidebarFolderItemProps {
  folder: NodeItem;
  childCount: number;
  isFolderMenuOpen: boolean;
  isDropTarget?: boolean;
  onOpenFolder: (folder: NodeItem) => void;
  onPreviewFolder?: (folder: NodeItem) => void;
  setActiveMenuFolderId: React.Dispatch<React.SetStateAction<string | null>>;
  handleRenameFolder: (folder: NodeItem) => void;
  handleMoveFolder: (folder: NodeItem) => void;
  handleDeleteFolder: (folder: NodeItem) => void;
  // Hierarchical Tree props
  workspaceId?: string;
  depth?: number;
  treeState?: ReturnType<typeof useFolderTreeState>;
  activeResourceId?: string | null;
  activeMenuFolderId?: string | null;
  activeMenuResourceId?: string | null;
  setActiveMenuResourceId?: React.Dispatch<React.SetStateAction<string | null>>;
  copiedId?: string | null;
  setCopiedId?: React.Dispatch<React.SetStateAction<string | null>>;
  tabs?: WorkspaceTab[];
  onInactivateTab?: (tabId: string) => void;
  onInactivateOtherTabs?: (tabId: string) => void;
  onCloseTab?: (tabId: string) => void;
  onSelectResource?: (resource: ResourceItem) => void;
  onEditResource?: (resource: ResourceItem) => void;
  onMoveResource?: (resource: ResourceItem) => void;
  onDeleteResource?: (resource: ResourceItem) => void;
}

export function SortableSidebarFolderItem({
  folder,
  childCount,
  isFolderMenuOpen,
  isDropTarget = false,
  onOpenFolder,
  onPreviewFolder,
  setActiveMenuFolderId,
  handleRenameFolder,
  handleMoveFolder,
  handleDeleteFolder,
  workspaceId,
  depth = 0,
  treeState,
  activeResourceId,
  activeMenuFolderId,
  activeMenuResourceId,
  setActiveMenuResourceId,
  copiedId,
  setCopiedId,
  tabs,
  onInactivateTab,
  onInactivateOtherTabs,
  onCloseTab,
  onSelectResource,
  onEditResource,
  onMoveResource,
  onDeleteResource,
}: SortableSidebarFolderItemProps) {
  const modals = useExplorerModals();
  const [localMenuResourceId, setLocalMenuResourceId] = useState<string | null>(null);
  const [localCopiedId, setLocalCopiedId] = useState<string | null>(null);
  const effectiveMenuResourceId = activeMenuResourceId !== undefined ? activeMenuResourceId : localMenuResourceId;
  const effectiveSetMenuResourceId = setActiveMenuResourceId || setLocalMenuResourceId;
  const effectiveCopiedId = copiedId !== undefined ? copiedId : localCopiedId;
  const effectiveSetCopiedId = setCopiedId || setLocalCopiedId;
  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id: folder.id });

  const style: React.CSSProperties = {
    transform: CSS.Translate.toString(transform),
    transition,
  };

  const isExpanded = treeState ? treeState.isExpanded(folder.id) : false;
  const effectiveWorkspaceId = folder.workspaceId || workspaceId;

  const { moveOptimistic } = useOptimisticMove();
  const [isHtml5DropTarget, setIsHtml5DropTarget] = useState(false);
  const springTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (springTimerRef.current) {
        clearTimeout(springTimerRef.current);
      }
    };
  }, []);

  const handleDragOver = (e: React.DragEvent) => {
    const isBatch =
      e.dataTransfer.types.includes(MINDSPACE_BATCH_MIME) ||
      e.dataTransfer.types.includes('application/json');

    if (isBatch) {
      e.preventDefault();
      e.stopPropagation();
      e.dataTransfer.dropEffect = 'move';
      setIsHtml5DropTarget(true);

      // Spring-loaded folder hover: if collapsed and treeState exists, auto-expand after 600ms
      if (!isExpanded && treeState && !springTimerRef.current) {
        springTimerRef.current = setTimeout(() => {
          treeState.expand(folder.id);
          springTimerRef.current = null;
        }, 600);
      }
    }
  };

  const handleDragLeave = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setIsHtml5DropTarget(false);
    if (springTimerRef.current) {
      clearTimeout(springTimerRef.current);
      springTimerRef.current = null;
    }
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setIsHtml5DropTarget(false);
    if (springTimerRef.current) {
      clearTimeout(springTimerRef.current);
      springTimerRef.current = null;
    }

    const batch = decodeBatchDragData(e);
    if (batch && (batch.resourceIds.length > 0 || batch.folderIds.length > 0)) {
      if (batch.folderIds.includes(folder.id)) {
        return; // Prevent circular drop
      }
      moveOptimistic({
        resourceIds: batch.resourceIds,
        folderIds: batch.folderIds,
        target: {
          workspaceId: effectiveWorkspaceId || null,
          parentNodeId: folder.id,
        },
        destinationName: folder.name,
      });
    }
  };

  // Lazy-load child contents only when expanded
  const { childFolders, childResources, isLoading } = useFolderContents(
    effectiveWorkspaceId,
    folder.id,
    isExpanded
  );

  return (
    <div
      ref={setNodeRef}
      style={style}
      className={`flex flex-col w-full ${isDragging ? 'opacity-30' : ''}`}
    >
      {/* Folder Row */}
      <div
        {...attributes}
        {...listeners}
        onDragOver={handleDragOver}
        onDragLeave={handleDragLeave}
        onDrop={handleDrop}
        className={`group relative flex items-center justify-between rounded-lg px-2 py-1.5 text-xs transition-all touch-none select-none cursor-pointer ${
          isFolderMenuOpen ? 'z-30' : ''
        } ${
          isDropTarget || isHtml5DropTarget
            ? 'ring-2 ring-amber-500/80 bg-amber-500/15 text-[var(--text-primary)] scale-[1.02]'
            : 'text-[var(--text-secondary)] hover:bg-[var(--surface-hover)] hover:text-[var(--text-primary)]'
        }`}
      >
        {/* Folder Label + Expand Chevron */}
        <div
          onClick={() => onOpenFolder(folder)}
          className="flex min-w-0 flex-1 items-center gap-1.5"
          title={folder.name}
        >
          {/* Chevron Expand/Collapse Button */}
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              treeState?.toggle(folder.id);
            }}
            title={isExpanded ? 'Collapse folder' : 'Expand folder'}
            className="flex h-4 w-4 shrink-0 items-center justify-center rounded hover:bg-[var(--surface-hover)] text-[var(--text-muted)] hover:text-[var(--text-primary)] transition-colors cursor-pointer -ml-0.5"
          >
            <ChevronRight
              className={`h-3 w-3 transition-transform duration-150 ${
                isExpanded ? 'rotate-90 text-[var(--text-primary)]' : childCount === 0 ? 'opacity-40' : ''
              }`}
            />
          </button>

          <ContainerIcon
            icon={folder.icon}
            color={folder.color}
            className={`h-3.5 w-3.5 shrink-0 ${isDropTarget ? 'scale-110' : ''}`}
          />
          <span className="truncate text-xs font-medium">{folder.name}</span>
          <span className="text-[10px] text-[var(--text-muted)] shrink-0 font-mono">
            ({childCount})
          </span>
          {isDropTarget && (
            <span className="ml-auto mr-1 text-[10px] font-semibold text-amber-600 dark:text-amber-400 bg-amber-500/10 rounded px-1.5 py-0.5">
              Move here
            </span>
          )}
        </div>

        {/* Action Bar: Icons only with smooth gradient fade */}
        {!isDropTarget && (
          <div
            className={`absolute inset-y-0 right-0 flex items-center gap-1 pl-8 pr-1.5 bg-gradient-to-r from-transparent via-[var(--surface-hover)]/90 to-[var(--surface-hover)] rounded-r-lg transition-all duration-150 ${
              isFolderMenuOpen
                ? 'opacity-100 pointer-events-auto z-20'
                : 'opacity-0 group-hover:opacity-100 pointer-events-none group-hover:pointer-events-auto z-10'
            }`}
          >
            {onPreviewFolder && (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onPreviewFolder(folder);
                }}
                title="Preview folder"
                className="flex h-5 w-5 items-center justify-center rounded bg-[var(--surface)] border border-[var(--border)] text-[var(--text-secondary)] hover:text-[var(--primary)] hover:border-[var(--primary)] hover:bg-[var(--surface-hover)] transition-all cursor-pointer shadow-xs"
              >
                <Eye className="h-3 w-3" />
              </button>
            )}

            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onOpenFolder(folder);
              }}
              title="Open in sidebar"
              className="flex h-5 w-5 items-center justify-center rounded-badge bg-[var(--primary-soft)] text-[var(--primary)] hover:bg-[var(--primary)] hover:text-[var(--on-primary)] transition-colors cursor-pointer"
            >
              <ArrowRight className="h-3 w-3" />
            </button>

            {/* Folder Options Menu */}
            <div
              className="relative"
              data-menu-container="true"
              onPointerDown={(e) => e.stopPropagation()}
            >
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setActiveMenuFolderId((prev) => (prev === folder.id ? null : folder.id));
                }}
                title="More options"
                className={`flex h-5 w-5 items-center justify-center rounded transition-colors cursor-pointer ${
                  isFolderMenuOpen
                    ? 'bg-[var(--surface-hover)] text-[var(--text-primary)]'
                    : 'text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--surface-hover)]'
                }`}
              >
                <MoreVertical className="h-3 w-3" />
              </button>

              {isFolderMenuOpen && (
                <div
                  className="absolute right-0 top-7 z-50 w-32 rounded-lg border border-[var(--border)] bg-[var(--surface)] p-1 shadow-lg animate-in fade-in zoom-in-95 duration-100"
                  onClick={(e) => e.stopPropagation()}
                >
                  <button
                    type="button"
                    onClick={() => {
                      setActiveMenuFolderId(null);
                      modals.openCustomizeFolder(folder);
                    }}
                    className="flex w-full items-center gap-1.5 rounded px-2 py-1 text-xs text-[var(--text-primary)] hover:bg-[var(--surface-hover)] transition-colors cursor-pointer"
                  >
                    <Palette className="h-3 w-3 text-[var(--text-muted)]" />
                    <span>Customize</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setActiveMenuFolderId(null);
                      handleRenameFolder(folder);
                    }}
                    className="flex w-full items-center gap-1.5 rounded px-2 py-1 text-xs text-[var(--text-primary)] hover:bg-[var(--surface-hover)] transition-colors cursor-pointer"
                  >
                    <Pencil className="h-3 w-3 text-[var(--text-muted)]" />
                    <span>Rename</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setActiveMenuFolderId(null);
                      handleMoveFolder(folder);
                    }}
                    className="flex w-full items-center gap-1.5 rounded px-2 py-1 text-xs text-[var(--text-primary)] hover:bg-[var(--surface-hover)] transition-colors cursor-pointer"
                  >
                    <FolderInput className="h-3 w-3 text-[var(--text-muted)]" />
                    <span>Move</span>
                  </button>
                  <div className="my-1 border-t border-[var(--border)]" />
                  <button
                    type="button"
                    onClick={() => {
                      setActiveMenuFolderId(null);
                      handleDeleteFolder(folder);
                    }}
                    className="flex w-full items-center gap-1.5 rounded px-2 py-1 text-xs text-red-500 hover:bg-red-500/10 transition-colors cursor-pointer"
                  >
                    <Trash2 className="h-3 w-3" />
                    <span>Delete</span>
                  </button>
                </div>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Nested Branch when expanded */}
      {isExpanded && (
        <div className="relative ml-2.5 pl-2.5 border-l border-[var(--border-subtle)] space-y-0.5 mt-0.5 mb-1 animate-in fade-in slide-in-from-top-1 duration-150">
          {isLoading ? (
            <div className="flex items-center gap-2 py-1 px-2 text-[10.5px] text-[var(--text-muted)]">
              <Loader2 className="h-3 w-3 animate-spin text-amber-500" />
              <span>Loading...</span>
            </div>
          ) : childFolders.length === 0 && childResources.length === 0 ? (
            <div className="px-2 py-1 text-[10.5px] text-[var(--text-muted)] italic font-mono">
              Empty folder
            </div>
          ) : (
            <>
              {/* Recursive child sub-folders */}
              {childFolders.map((subFolder) => {
                const subChildCount =
                  (subFolder._count?.children ?? 0) + (subFolder._count?.resources ?? 0);
                return (
                  <SortableSidebarFolderItem
                    key={subFolder.id}
                    folder={subFolder}
                    childCount={subChildCount}
                    workspaceId={effectiveWorkspaceId}
                    isFolderMenuOpen={activeMenuFolderId === subFolder.id}
                    isDropTarget={false}
                    onOpenFolder={onOpenFolder}
                    onPreviewFolder={onPreviewFolder}
                    setActiveMenuFolderId={setActiveMenuFolderId}
                    handleRenameFolder={handleRenameFolder}
                    handleMoveFolder={handleMoveFolder}
                    handleDeleteFolder={handleDeleteFolder}
                    depth={depth + 1}
                    treeState={treeState}
                    activeResourceId={activeResourceId}
                    activeMenuFolderId={activeMenuFolderId}
                    activeMenuResourceId={effectiveMenuResourceId}
                    setActiveMenuResourceId={effectiveSetMenuResourceId}
                    copiedId={effectiveCopiedId}
                    setCopiedId={effectiveSetCopiedId}
                    tabs={tabs}
                    onInactivateTab={onInactivateTab}
                    onInactivateOtherTabs={onInactivateOtherTabs}
                    onCloseTab={onCloseTab}
                    onSelectResource={onSelectResource}
                    onEditResource={onEditResource}
                    onMoveResource={onMoveResource}
                    onDeleteResource={onDeleteResource}
                  />
                );
              })}

              {/* Nested Child Resources */}
              {childResources.map((res) => {
                const associatedTab = tabs?.find(
                  (t) => t.resourceId === res.id || (res.url && t.url === res.url)
                );
                return (
                  <SortableSidebarResourceItem
                    key={res.id}
                    resource={res}
                    isSelected={activeResourceId === res.id}
                    isMenuOpen={effectiveMenuResourceId === res.id}
                    associatedTab={associatedTab}
                    onInactivateTab={onInactivateTab}
                    onInactivateOtherTabs={onInactivateOtherTabs}
                    onCloseTab={onCloseTab}
                    onSelectResource={onSelectResource || (() => {})}
                    setActiveMenuResourceId={effectiveSetMenuResourceId}
                    onEditResource={onEditResource}
                    onMoveResource={onMoveResource}
                    onDeleteResource={onDeleteResource}
                    copiedId={effectiveCopiedId}
                    setCopiedId={effectiveSetCopiedId}
                  />
                );
              })}
            </>
          )}
        </div>
      )}
    </div>
  );
}
