import { useState, useRef, useEffect } from 'react';
import { Link, useNavigate } from '@tanstack/react-router';
import { type NodeItem } from '../../../lib/api';
import { formatRelativeTime } from '../../../lib/date';
import { uploadQueueStore } from '../../resources';
import {
  useOptimisticMove,
  decodeBatchDragData,
  encodeBatchDragData,
  setBatchDragGhost,
  MINDSPACE_BATCH_MIME,
  ContainerIcon,
  ContainerIconBox,
  useExplorerModals,
} from '../../explorer';
import { resolveFolderColor } from '../../explorer/components/ContainerIcon';
import { explorerSelectionStore } from '../../explorer/stores/useExplorerSelectionStore';
import {
  Folder,
  MoreVertical,
  Pencil,
  MoveRight,
  Trash2,
  ChevronRight,
  GripVertical,
  Check,
  Palette,
} from 'lucide-react';
import type { ViewMode } from '../../../components/ui/ViewModeSwitcher';
import {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
} from '../../../components/ui/dropdown-menu';

export type ContainerViewMode = ViewMode | 'headlines' | 'cards';

export interface ContainerCardProps {
  node: NodeItem;
  workspaceId: string;
  viewMode?: ContainerViewMode;
  isSelected?: boolean;
  onToggleSelect?: (e: React.MouseEvent) => void;
  onClick?: (node: NodeItem, e?: React.MouseEvent) => void;
  onRename?: (node: NodeItem) => void;
  onMove?: (node: NodeItem) => void;
  onDelete?: (node: NodeItem) => void;
  onReorder?: (draggedIds: string[], targetId: string, position: 'before' | 'after') => void;
  dragHandleProps?: Record<string, any>;
  isDragging?: boolean;
  isOverlay?: boolean;
  isExpanded?: boolean;
  onToggleExpand?: (nodeId: string) => void;
}

export function ContainerCard({
  node,
  workspaceId,
  viewMode = 'grid',
  isSelected = false,
  onToggleSelect,
  onClick,
  onRename,
  onMove,
  onDelete,
  onReorder,
  dragHandleProps: _dragHandleProps,
  isDragging = false,
  isOverlay = false,
  isExpanded = false,
  onToggleExpand,
}: ContainerCardProps) {
  const navigate = useNavigate();
  const modals = useExplorerModals();
  const colorStyle = resolveFolderColor(node.color);

  const handleItemClick = (e: React.MouseEvent) => {
    if (onClick) {
      onClick(node, e);
    } else {
      navigate({
        to: '/workspaces/$workspaceId/nodes/$nodeId',
        params: { workspaceId, nodeId: node.id },
      });
    }
  };

  const childCount = node._count?.children ?? 0;
  const resourceCount = node._count?.resources ?? 0;
  const totalItems = childCount + resourceCount;

  const { moveOptimistic } = useOptimisticMove();
  const [dropPosition, setDropPosition] = useState<'inside' | 'before' | 'after' | null>(null);
  const isDropTarget = dropPosition === 'inside';
  const springTimerRef = useRef<NodeJS.Timeout | null>(null);

  useEffect(() => {
    return () => {
      if (springTimerRef.current) {
        clearTimeout(springTimerRef.current);
      }
    };
  }, []);

  const handleDragOver = (e: React.DragEvent) => {
    const isFiles = e.dataTransfer.types.includes('Files');
    const isBatch =
      e.dataTransfer.types.includes(MINDSPACE_BATCH_MIME) ||
      e.dataTransfer.types.includes('application/json');

    if (isFiles || isBatch) {
      e.preventDefault();
      e.stopPropagation();
      e.dataTransfer.dropEffect = 'move';

      const selectionSnap = explorerSelectionStore.getSnapshot();
      const hasDraggedFolders = selectionSnap.selectedFolderIds.size > 0;

      // If dragging sibling folders and onReorder is provided, check top/bottom edges for reordering
      if (hasDraggedFolders && onReorder) {
        const rect = e.currentTarget.getBoundingClientRect();
        const relY = (e.clientY - rect.top) / rect.height;

        if (relY < 0.25) {
          setDropPosition('before');
          if (springTimerRef.current) {
            clearTimeout(springTimerRef.current);
            springTimerRef.current = null;
          }
          return;
        } else if (relY > 0.75) {
          setDropPosition('after');
          if (springTimerRef.current) {
            clearTimeout(springTimerRef.current);
            springTimerRef.current = null;
          }
          return;
        }
      }

      setDropPosition('inside');

      // Spring-loaded folder hover: if collapsed, auto-expand after 600ms
      if (!isExpanded && onToggleExpand && !springTimerRef.current) {
        springTimerRef.current = setTimeout(() => {
          onToggleExpand(node.id);
          springTimerRef.current = null;
        }, 600);
      }
    }
  };

  const handleDragLeave = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (!e.currentTarget.contains(e.relatedTarget as Node)) {
      setDropPosition(null);
      if (springTimerRef.current) {
        clearTimeout(springTimerRef.current);
        springTimerRef.current = null;
      }
    }
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    const pos = dropPosition;
    setDropPosition(null);
    if (springTimerRef.current) {
      clearTimeout(springTimerRef.current);
      springTimerRef.current = null;
    }

    // 1. Process batch/resource drag payload
    const batch = decodeBatchDragData(e);
    if (batch && (batch.resourceIds.length > 0 || batch.folderIds.length > 0)) {
      // Reorder sibling folders if dropped on top/bottom edge
      if (
        (pos === 'before' || pos === 'after') &&
        batch.folderIds.length > 0 &&
        !batch.folderIds.includes(node.id)
      ) {
        onReorder?.(batch.folderIds, node.id, pos);
        return;
      }

      // Prevent circular drop: cannot drop a folder into itself
      if (batch.folderIds.includes(node.id)) {
        return;
      }
      moveOptimistic({
        resourceIds: batch.resourceIds,
        folderIds: batch.folderIds,
        target: {
          workspaceId,
          parentNodeId: node.id,
        },
        destinationName: node.name,
      });
      return;
    }

    // 2. Fallback to OS file uploads
    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      uploadQueueStore.enqueueFiles(Array.from(e.dataTransfer.files), {
        workspaceId,
        parentNodeId: node.id,
      });
    }
  };

  const handleFolderDragStart = (e: React.DragEvent) => {
    const selectionSnap = explorerSelectionStore.getSnapshot();
    const isCurrentlySelected = selectionSnap.selectedFolderIds.has(node.id);

    let targetResourceIds: string[];
    let targetFolderIds: string[];

    if (isCurrentlySelected) {
      targetResourceIds = Array.from(selectionSnap.selectedResourceIds);
      targetFolderIds = Array.from(selectionSnap.selectedFolderIds);
    } else {
      explorerSelectionStore.clearSelection();
      explorerSelectionStore.toggleFolder(node.id, false);
      targetResourceIds = [];
      targetFolderIds = [node.id];
    }

    const count = targetResourceIds.length + targetFolderIds.length;
    encodeBatchDragData(e, {
      resourceIds: targetResourceIds,
      folderIds: targetFolderIds,
      sourceWorkspaceId: workspaceId,
      sourceParentNodeId: node.parentNodeId,
    });

    setBatchDragGhost(e, node.name, count, 'folder');
  };

  const renderMenu = (trigger: React.ReactNode) => {
    if (!onRename && !onMove && !onDelete) return null;
    return (
      <DropdownMenu>
        <DropdownMenuTrigger asChild onClick={(e) => e.stopPropagation()}>
          {trigger}
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-36" onClick={(e) => e.stopPropagation()}>
          <DropdownMenuItem
            onClick={(e) => {
              e.stopPropagation();
              modals.openCustomizeFolder(node);
            }}
          >
            <Palette className="h-3.5 w-3.5 text-[var(--text-muted)]" />
            <span>Customize</span>
          </DropdownMenuItem>
          {onRename && (
            <DropdownMenuItem
              onClick={(e) => {
                e.stopPropagation();
                onRename(node);
              }}
            >
              <Pencil className="h-3.5 w-3.5 text-[var(--text-muted)]" />
              <span>Rename</span>
            </DropdownMenuItem>
          )}
          {onMove && (
            <DropdownMenuItem
              onClick={(e) => {
                e.stopPropagation();
                onMove(node);
              }}
            >
              <MoveRight className="h-3.5 w-3.5 text-[var(--text-muted)]" />
              <span>Move</span>
            </DropdownMenuItem>
          )}
          {onDelete && (
            <>
              {(onRename || onMove) && <DropdownMenuSeparator />}
              <DropdownMenuItem
                onClick={(e) => {
                  e.stopPropagation();
                  onDelete(node);
                }}
                className="text-red-600 focus:text-red-600 focus:bg-red-500/10 dark:text-red-400 dark:focus:text-red-400"
              >
                <Trash2 className="h-3.5 w-3.5 text-red-500" />
                <span>Delete</span>
              </DropdownMenuItem>
            </>
          )}
        </DropdownMenuContent>
      </DropdownMenu>
    );
  };


  // -------------------------------------------------------------
  // HEADLINES VIEW (Ultra-dense 1-line power-user row)
  // -------------------------------------------------------------
  if (viewMode === 'headlines') {
    return (
      <div
        onClick={handleItemClick}
        draggable={!isOverlay}
        onDragStart={handleFolderDragStart}
        onDragOver={handleDragOver}
        onDragLeave={handleDragLeave}
        onDrop={handleDrop}
        className={`group relative flex h-9 items-center justify-between gap-3 border-b border-[var(--border-subtle)] px-2.5 text-xs transition-colors select-none cursor-pointer ${
          isSelected
            ? 'bg-amber-500/10 border-l-2 border-l-amber-500'
            : isDropTarget
              ? 'bg-[var(--primary)]/15 ring-2 ring-[var(--primary)]/40 scale-[1.01]'
              : isDragging
                ? 'opacity-40 bg-[var(--surface-hover)]'
                : isOverlay
                  ? 'bg-[var(--surface)] shadow-md border border-[var(--border)] rounded-md opacity-95'
                  : 'hover:bg-[var(--surface-hover)]'
        }`}
      >
        {/* Top insertion line */}
        {dropPosition === 'before' && (
          <div className="absolute -top-1 left-0 right-0 h-1 bg-[var(--primary)] shadow-[0_0_8px_var(--primary)] rounded-full z-40 pointer-events-none animate-in fade-in duration-100" />
        )}
        {/* Bottom insertion line */}
        {dropPosition === 'after' && (
          <div className="absolute -bottom-1 left-0 right-0 h-1 bg-[var(--primary)] shadow-[0_0_8px_var(--primary)] rounded-full z-40 pointer-events-none animate-in fade-in duration-100" />
        )}
        <div className="flex items-center gap-2 min-w-0 flex-1">
          {/* Checkbox */}
          <div
            onClick={(e) => {
              e.stopPropagation();
              onToggleSelect?.(e);
            }}
            className={`shrink-0 transition-opacity duration-150 ${
              isSelected ? 'opacity-100' : 'opacity-0 group-hover:opacity-100'
            }`}
            title={isSelected ? 'Deselect folder' : 'Select folder'}
          >
            <div
              className={`flex h-4 w-4 items-center justify-center rounded-badge border transition-colors cursor-pointer ${
                isSelected
                  ? 'bg-[var(--primary)] border-[var(--primary)] text-[var(--on-primary)]'
                  : 'border-[var(--border)] bg-[var(--surface)] hover:border-[var(--primary)] text-transparent'
              }`}
            >
              <Check className={`h-2.5 w-2.5 stroke-[3] ${isSelected ? 'text-[var(--on-primary)]' : 'opacity-0'}`} />
            </div>
          </div>

          {onToggleExpand && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onToggleExpand(node.id);
              }}
              title={isExpanded ? 'Collapse folder contents' : 'Expand folder contents'}
              className="flex h-5 w-5 shrink-0 items-center justify-center rounded hover:bg-[var(--surface-subtle)] text-[var(--text-muted)] hover:text-[var(--text-primary)] transition-colors cursor-pointer -ml-1"
            >
              <ChevronRight
                className={`h-3.5 w-3.5 transition-transform duration-150 ${
                  isExpanded ? 'rotate-90 text-[var(--text-primary)]' : totalItems === 0 ? 'opacity-40' : ''
                }`}
              />
            </button>
          )}

          <div
            title="Drag to move or reorder"
            className="relative flex h-5 w-5 shrink-0 items-center justify-center rounded-xs transition-colors text-amber-500 cursor-grab active:cursor-grabbing"
          >
            <div className="group-hover:hidden flex items-center justify-center">
              <ContainerIcon icon={node.icon} color={node.color} className="h-3.5 w-3.5" />
            </div>
            <div className="hidden group-hover:flex items-center justify-center text-[var(--text-muted)] hover:text-[var(--text-primary)]">
              <GripVertical className="h-3.5 w-3.5" />
            </div>
          </div>

          <span className="truncate font-medium text-[var(--text-primary)] group-hover:text-[var(--primary)] transition-colors">
            {node.name}
          </span>

          <span className="shrink-0 font-mono text-[10.5px] text-[var(--text-muted)] bg-[var(--surface-subtle)] border border-[var(--border-subtle)] px-1.5 py-0.2 rounded-xs">
            {totalItems} {totalItems === 1 ? 'item' : 'items'}
          </span>

          {isDropTarget && (
            <span className="shrink-0 text-[10.5px] font-semibold text-[var(--primary)] bg-[var(--primary)]/15 border border-[var(--primary)]/30 px-2 py-0.2 rounded-full animate-pulse">
              Drop to move into {node.name}
            </span>
          )}
        </div>

        <div className="flex items-center gap-3 shrink-0">
          <div onClick={(e) => e.stopPropagation()} className="opacity-0 group-hover:opacity-100 transition-opacity">
            {renderMenu(
              <button
                type="button"
                aria-label={`Options for ${node.name}`}
                className="flex h-6 w-6 items-center justify-center rounded-xs text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--surface-subtle)] transition-colors cursor-pointer"
              >
                <MoreVertical className="h-3 w-3" />
              </button>
            )}
          </div>

          <span className="font-mono text-[11px] text-[var(--text-muted)] min-w-[70px] text-right">
            {formatRelativeTime(node.updatedAt || node.createdAt) || 'Recently'}
          </span>
        </div>
      </div>
    );
  }

  // -------------------------------------------------------------
  // LIST VIEW ROW
  // -------------------------------------------------------------
  if (viewMode === 'list') {
    return (
      <div
        onClick={handleItemClick}
        draggable={!isOverlay}
        onDragStart={handleFolderDragStart}
        onDragOver={handleDragOver}
        onDragLeave={handleDragLeave}
        onDrop={handleDrop}
        className={`group relative flex items-center justify-between px-3 py-2 border-b border-[var(--border-subtle)] transition-colors cursor-pointer select-none ${
          isSelected
            ? 'bg-amber-500/10 border-l-2 border-l-amber-500'
            : isDropTarget
              ? 'bg-[var(--primary)]/15 ring-2 ring-[var(--primary)]/40 scale-[1.01]'
              : isDragging
                ? 'opacity-30'
                : isOverlay
                  ? 'shadow-lg border border-[var(--border)] bg-[var(--surface)]'
                  : 'hover:bg-[var(--surface-hover)]'
        }`}
      >
        {/* Top insertion line */}
        {dropPosition === 'before' && (
          <div className="absolute -top-1 left-0 right-0 h-1 bg-[var(--primary)] shadow-[0_0_8px_var(--primary)] rounded-full z-40 pointer-events-none animate-in fade-in duration-100" />
        )}
        {/* Bottom insertion line */}
        {dropPosition === 'after' && (
          <div className="absolute -bottom-1 left-0 right-0 h-1 bg-[var(--primary)] shadow-[0_0_8px_var(--primary)] rounded-full z-40 pointer-events-none animate-in fade-in duration-100" />
        )}
        <div className="flex items-center gap-2.5 min-w-0 flex-1">
          {/* Checkbox */}
          <div
            onClick={(e) => {
              e.stopPropagation();
              onToggleSelect?.(e);
            }}
            className={`shrink-0 transition-opacity duration-150 ${
              isSelected ? 'opacity-100' : 'opacity-0 group-hover:opacity-100'
            }`}
            title={isSelected ? 'Deselect folder' : 'Select folder'}
          >
            <div
              className={`flex h-4 w-4 items-center justify-center rounded-badge border transition-colors cursor-pointer ${
                isSelected
                  ? 'bg-[var(--primary)] border-[var(--primary)] text-[var(--on-primary)]'
                  : 'border-[var(--border)] bg-[var(--surface)] hover:border-[var(--primary)] text-transparent'
              }`}
            >
              <Check className={`h-2.5 w-2.5 stroke-[3] ${isSelected ? 'text-[var(--on-primary)]' : 'opacity-0'}`} />
            </div>
          </div>

          {onToggleExpand && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onToggleExpand(node.id);
              }}
              title={isExpanded ? 'Collapse folder contents' : 'Expand folder contents'}
              className="flex h-7 w-6 shrink-0 items-center justify-center rounded hover:bg-[var(--surface-subtle)] text-[var(--text-muted)] hover:text-[var(--text-primary)] transition-colors cursor-pointer -ml-1"
            >
              <ChevronRight
                className={`h-4 w-4 transition-transform duration-150 ${
                  isExpanded ? 'rotate-90 text-[var(--text-primary)]' : totalItems === 0 ? 'opacity-40' : ''
                }`}
              />
            </button>
          )}

          {/* Enriched 80x56 Folder Box (Left-most) */}
          <div
            className="relative h-14 w-20 shrink-0 overflow-hidden rounded-md border flex items-center justify-center select-none shadow-2xs group/folder"
            style={{
              backgroundColor: colorStyle.bg,
              borderColor: colorStyle.border,
              color: colorStyle.text,
            }}
          >
            <ContainerIcon icon={node.icon} color={node.color} className="h-6 w-6" />

            {/* Drag handle overlay: reveals directly on the folder box on hover */}
            <div
              title="Drag to move or reorder"
              className="absolute inset-0 z-20 flex items-center justify-center bg-black/55 backdrop-blur-[1px] opacity-0 group-hover:opacity-100 transition-opacity cursor-grab active:cursor-grabbing text-white"
            >
              <GripVertical className="h-4 w-4 drop-shadow-sm" />
            </div>
          </div>

          <div className="min-w-0 flex-1 space-y-0.5">
            <div className="flex items-center gap-2">
              <span className="truncate text-xs font-semibold text-[var(--text-primary)] group-hover:text-[var(--primary)] transition-colors">
                {node.name}
              </span>
              <span className="font-mono text-[10px] text-[var(--text-muted)] bg-[var(--surface-subtle)] border border-[var(--border-subtle)] px-1.5 py-0.2 rounded-xs">
                {totalItems} {totalItems === 1 ? 'item' : 'items'}
              </span>
              {isDropTarget && (
                <span className="font-semibold text-[10px] text-[var(--primary)] bg-[var(--primary)]/15 border border-[var(--primary)]/30 px-2 py-0.2 rounded-full animate-pulse">
                  Drop to move into {node.name}
                </span>
              )}
            </div>
            <p className="font-mono text-[10.5px] text-[var(--text-muted)] truncate">
              {childCount > 0 ? `${childCount} subfolders · ` : ''}Updated {formatRelativeTime(node.updatedAt || node.createdAt)}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-3 shrink-0">
          <ChevronRight className="h-3.5 w-3.5 text-[var(--text-muted)] opacity-0 group-hover:opacity-100 transition-opacity" />
          <div onClick={(e) => e.stopPropagation()} className="opacity-0 group-hover:opacity-100 transition-opacity">
            {renderMenu(
              <button
                type="button"
                aria-label={`Options for ${node.name}`}
                className="flex h-6 w-6 items-center justify-center rounded-xs text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--surface-subtle)] transition-colors cursor-pointer"
              >
                <MoreVertical className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
          <span className="font-mono text-[11px] text-[var(--text-muted)] min-w-[70px] text-right">
            {formatRelativeTime(node.updatedAt || node.createdAt) || 'Recently'}
          </span>
        </div>
      </div>
    );
  }

  // -------------------------------------------------------------
  // DOCUMENT VIEW ROW
  // -------------------------------------------------------------
  if (viewMode === 'document') {
    return (
      <div
        className={`group relative flex items-center gap-3 w-full ${isDragging ? 'opacity-30' : ''} ${
          isOverlay ? 'shadow-xl rounded-lg bg-[var(--surface)] ring-1 ring-[var(--primary)]/30' : ''
        }`}
      >
          <div
            className="flex shrink-0 items-center justify-center text-[var(--text-muted)] group-hover:text-[var(--text-primary)] transition-colors cursor-grab active:cursor-grabbing p-1"
            title="Drag to move or reorder"
          >
            <GripVertical className="h-3.5 w-3.5" />
          </div>

        <Link
          to="/workspaces/$workspaceId/nodes/$nodeId"
          params={{ workspaceId, nodeId: node.id }}
          onDragOver={handleDragOver}
          onDragLeave={handleDragLeave}
          onDrop={handleDrop}
          className={`flex-1 flex flex-row items-center justify-between rounded-lg border bg-[var(--surface)] shadow-xs transition-all cursor-pointer overflow-hidden p-3 gap-3 ${
            isDropTarget
              ? 'border-[var(--primary)] ring-2 ring-[var(--primary)]/40 bg-[var(--primary)]/10 scale-[1.01]'
              : 'border-[var(--border)] hover:border-[var(--text-muted)]/30 hover:bg-[var(--surface-hover)]'
          }`}
        >
          <div className="flex items-center gap-3 min-w-0 flex-1">
            <ContainerIconBox icon={node.icon} color={node.color} size="lg" />

            <div className="space-y-0.5 min-w-0 flex-1">
              <h3 className="truncate text-xs font-semibold text-[var(--text-primary)] group-hover:text-[var(--primary)] transition-colors">
                {node.name}
              </h3>
              <div className="flex items-center gap-2 font-mono text-[10.5px] text-[var(--text-muted)] truncate">
                <span>{resourceCount} saves</span>
                {childCount > 0 && <span>· {childCount} folders</span>}
                <span>·</span>
                <span>{formatRelativeTime(node.updatedAt)}</span>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <ChevronRight className="h-3.5 w-3.5 text-[var(--text-muted)] group-hover:text-[var(--text-primary)] transition-colors" />
            <div onClick={(e) => e.stopPropagation()}>
              {renderMenu(
                <button
                  type="button"
                  aria-label={`Options for ${node.name}`}
                  className="rounded p-1 text-[var(--text-muted)] hover:bg-[var(--surface-subtle)] hover:text-[var(--text-primary)] transition-colors cursor-pointer"
                >
                  <MoreVertical className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
          </div>
        </Link>
      </div>
    );
  }

  // -------------------------------------------------------------
  // CARDS / GRID VIEW (High-Craft Refined Linear Folder Card)
  // -------------------------------------------------------------
  return (
    <div
      onClick={handleItemClick}
      draggable={!isOverlay}
      onDragStart={handleFolderDragStart}
      onDragOver={handleDragOver}
      onDragLeave={handleDragLeave}
      onDrop={handleDrop}
      className={`group relative flex flex-col justify-between h-[116px] w-full rounded-card border bg-[var(--surface)] p-3.5 shadow-surface transition-colors select-none cursor-pointer ${
        isSelected
          ? 'border-[var(--primary)] bg-[var(--primary-soft)]'
          : isDropTarget
            ? 'border-[var(--primary)] bg-[var(--primary-soft)]'
            : isDragging
              ? 'opacity-30 border-[var(--border)]'
              : isOverlay
                ? 'border-[var(--primary)]'
                : 'border-[var(--border)] hover:border-[var(--primary)] hover:bg-[var(--surface-hover)]'
      }`}
    >
      {/* Top insertion line */}
      {dropPosition === 'before' && (
        <div className="absolute -top-1 left-0 right-0 h-1 bg-[var(--primary)] shadow-[0_0_8px_var(--primary)] rounded-full z-40 pointer-events-none animate-in fade-in duration-100" />
      )}
      {/* Bottom insertion line */}
      {dropPosition === 'after' && (
        <div className="absolute -bottom-1 left-0 right-0 h-1 bg-[var(--primary)] shadow-[0_0_8px_var(--primary)] rounded-full z-40 pointer-events-none animate-in fade-in duration-100" />
      )}
      {/* Top Header: Checkbox + Folder Icon + Drag Grip + Menu */}
      <div className="flex items-center justify-between gap-2 h-8">
        <div className="flex items-center gap-2 min-w-0">
          {/* Checkbox */}
          <div
            onClick={(e) => {
              e.stopPropagation();
              onToggleSelect?.(e);
            }}
            className={`shrink-0 transition-opacity duration-150 ${
              isSelected ? 'opacity-100' : 'opacity-0 group-hover:opacity-100'
            }`}
            title={isSelected ? 'Deselect folder' : 'Select folder'}
          >
            <div
              className={`flex h-4.5 w-4.5 items-center justify-center rounded-badge border transition-colors cursor-pointer ${
                isSelected
                  ? 'bg-[var(--primary)] border-[var(--primary)] text-[var(--on-primary)]'
                  : 'border-[var(--border)] bg-[var(--surface)] hover:border-[var(--primary)] text-transparent'
              }`}
            >
              <Check className={`h-3 w-3 stroke-[3] ${isSelected ? 'text-[var(--on-primary)]' : 'opacity-0'}`} />
            </div>
          </div>

          <ContainerIconBox icon={node.icon} color={node.color} size="sm" />
          <span className="font-mono text-[10px] text-[var(--text-muted)] uppercase tracking-[0.12em]">
            Folder
          </span>
        </div>

        <div className="flex items-center gap-1 shrink-0">
            <div
              className="flex h-6 w-4 items-center justify-center opacity-0 group-hover:opacity-60 hover:opacity-100 transition-opacity cursor-grab active:cursor-grabbing text-[var(--text-muted)]"
              title="Drag to move or reorder"
            >
              <GripVertical className="h-3.5 w-3.5" />
            </div>

          {onToggleExpand && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onToggleExpand(node.id);
              }}
              title={isExpanded ? 'Collapse drawer' : 'Expand contents'}
              className={`flex h-6 items-center gap-1 rounded-xs px-1.5 font-mono text-[10px] border transition-all cursor-pointer ${
                isExpanded
                  ? 'bg-amber-500/15 border-amber-500/30 text-amber-500 font-semibold'
                  : 'border-transparent text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--surface-subtle)]'
              }`}
            >
              <span>{isExpanded ? 'Hide' : 'Expand'}</span>
              <ChevronRight
                className={`h-3 w-3 transition-transform duration-150 ${
                  isExpanded ? 'rotate-90' : totalItems === 0 ? 'opacity-40' : ''
                }`}
              />
            </button>
          )}

          <div onClick={(e) => e.stopPropagation()}>
            {renderMenu(
              <button
                type="button"
                aria-label={`Options for ${node.name}`}
                className="flex h-6 w-6 items-center justify-center rounded-xs text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--surface-subtle)] transition-colors cursor-pointer"
              >
                <MoreVertical className="h-3 w-3" />
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Middle: Folder Name */}
      <div className="my-1.5 min-w-0">
        <h3 className="truncate text-xs font-semibold text-[var(--text-primary)] group-hover:text-[var(--primary)] transition-colors">
          {node.name}
        </h3>
      </div>

      {/* Bottom Footer: Monospace Item Count & Relative Time */}
      <div className="flex items-center justify-between border-t border-[var(--border-subtle)] pt-2 font-mono text-[10.5px] text-[var(--text-muted)] h-6">
        <span>
          {totalItems} {totalItems === 1 ? 'save' : 'saves'}
          {childCount > 0 ? ` · ${childCount} fld` : ''}
        </span>
        <span>{formatRelativeTime(node.updatedAt || node.createdAt) || 'Recently'}</span>
      </div>

      {/* Drop into folder highlight overlay */}
      {isDropTarget && (
        <div className="absolute inset-0 pointer-events-none flex items-center justify-center bg-[var(--primary)]/10 backdrop-blur-[1px] rounded-lg border-2 border-[var(--primary)] animate-in fade-in duration-100 z-30">
          <div className="flex items-center gap-1.5 bg-[var(--surface)] text-[var(--primary)] border border-[var(--primary)]/30 px-3 py-1.5 rounded-full shadow-lg text-xs font-semibold">
            <Folder className="h-3.5 w-3.5" />
            <span>Move to {node.name}</span>
          </div>
        </div>
      )}
    </div>
  );
}
