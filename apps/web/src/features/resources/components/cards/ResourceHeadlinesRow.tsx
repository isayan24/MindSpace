import { useState } from 'react';
import { getResourceDomainOrBadge, type ResourceItem } from '../../../../lib/api';
import { formatRelativeTime } from '../../../../lib/date';
import { DomainFavicon } from '../../../../components/ui/DomainFavicon';
import { explorerSelectionStore } from '../../../explorer/stores/useExplorerSelectionStore';
import { encodeBatchDragData, setBatchDragGhost } from '../../../explorer/utils/dragUtils';
import {
  ExternalLink,
  MoreVertical,
  Pencil,
  FolderInput,
  Trash2,
  Copy,
  Check,
  GripVertical,
} from 'lucide-react';
import {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
} from '../../../../components/ui/dropdown-menu';

export interface ResourceHeadlinesRowProps {
  resource: ResourceItem;
  isSelected?: boolean;
  onToggleSelect?: (e: React.MouseEvent) => void;
  onClick?: (resource: ResourceItem, e?: React.MouseEvent) => void;
  onEdit?: (resource: ResourceItem) => void;
  onMove?: (resource: ResourceItem) => void;
  onDelete?: (resource: ResourceItem) => void;
  dragHandleProps?: Record<string, any>;
  isDragging?: boolean;
  isOverlay?: boolean;
}

export function ResourceHeadlinesRow({
  resource,
  isSelected = false,
  onToggleSelect,
  onClick,
  onEdit,
  onMove,
  onDelete,
  dragHandleProps: _dragHandleProps,
  isDragging = false,
  isOverlay = false,
}: ResourceHeadlinesRowProps) {
  const [isCopied, setIsCopied] = useState(false);

  const domain = getResourceDomainOrBadge(resource);

  const handleCopyUrl = async (e: React.MouseEvent) => {
    e.stopPropagation();
    if (!resource.url) return;
    try {
      await navigator.clipboard.writeText(resource.url);
      setIsCopied(true);
      setTimeout(() => setIsCopied(false), 2000);
    } catch {
      // Ignore clipboard error
    }
  };

  const handleDragStart = (e: React.DragEvent) => {
    const selectionSnap = explorerSelectionStore.getSnapshot();
    const isCurrentlySelected = selectionSnap.selectedResourceIds.has(resource.id);

    let targetResourceIds: string[];
    let targetFolderIds: string[];

    if (isCurrentlySelected) {
      targetResourceIds = Array.from(selectionSnap.selectedResourceIds);
      targetFolderIds = Array.from(selectionSnap.selectedFolderIds);
    } else {
      explorerSelectionStore.clearSelection();
      explorerSelectionStore.toggleResource(resource.id, false);
      targetResourceIds = [resource.id];
      targetFolderIds = [];
    }

    const count = targetResourceIds.length + targetFolderIds.length;
    encodeBatchDragData(e, {
      resourceIds: targetResourceIds,
      folderIds: targetFolderIds,
      sourceWorkspaceId: resource.workspaceId,
      sourceParentNodeId: resource.parentNodeId,
    });

    setBatchDragGhost(e, resource.title || 'Resource', count, resource.type);
  };

  return (
    <div
      onClick={(e) => onClick?.(resource, e)}
      draggable={!isOverlay}
      onDragStart={handleDragStart}
      className={`group relative flex h-9 items-center justify-between gap-3 border-b border-[var(--border-subtle)] px-2.5 text-xs transition-colors select-none cursor-pointer ${
        isSelected
          ? 'bg-[var(--primary)]/10 border-l-2 border-l-[var(--primary)]'
          : isDragging
            ? 'opacity-40 bg-[var(--surface-hover)]'
            : isOverlay
              ? 'bg-[var(--surface)] shadow-md border border-[var(--border)] rounded-md opacity-95'
              : 'hover:bg-[var(--surface-hover)]'
      }`}
    >
      {/* Left: Checkbox + Favicon + Title + Domain chip */}
      <div className="flex items-center gap-2.5 min-w-0 flex-1">
        <div
          onClick={(e) => {
            e.stopPropagation();
            onToggleSelect?.(e);
          }}
          className={`shrink-0 transition-opacity duration-150 ${
            isSelected ? 'opacity-100' : 'opacity-0 group-hover:opacity-100'
          }`}
          title={isSelected ? 'Deselect resource' : 'Select resource'}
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
        <div
          title="Drag to move or reorder"
          className="relative flex h-5 w-5 shrink-0 items-center justify-center rounded-xs transition-colors cursor-grab active:cursor-grabbing"
        >
          {/* Default Favicon */}
          <div className="group-hover:hidden flex items-center justify-center">
            <DomainFavicon
              url={resource.url}
              domain={domain}
              favicon={(resource.metadata as any)?.favicon}
              type={resource.type}
              size={15}
            />
          </div>

          {/* Grab icon: reveals directly in the favicon place on hover */}
          <div className="hidden group-hover:flex items-center justify-center text-[var(--text-muted)] hover:text-[var(--text-primary)]">
            <GripVertical className="h-3.5 w-3.5" />
          </div>
        </div>

        <span className="truncate font-medium text-[var(--text-primary)] group-hover:text-[var(--primary)] transition-colors">
          {resource.title || 'Untitled Save'}
        </span>

        {domain && (
          <span className="hidden sm:inline-flex shrink-0 font-mono text-[10.5px] text-[var(--text-muted)] bg-[var(--surface-subtle)] border border-[var(--border-subtle)] px-1.5 py-0.2 rounded-xs">
            {domain}
          </span>
        )}
      </div>

      {/* Right: Hover Action Strip (beside date) + Date (most right side) */}
      <div className="flex items-center gap-3 shrink-0">
        {/* Hover micro-action strip */}
        <div
          onClick={(e) => e.stopPropagation()}
          className="flex items-center gap-0.5 opacity-0 group-hover:opacity-100 transition-opacity"
        >
          {resource.url && (
            <button
              type="button"
              onClick={handleCopyUrl}
              title={isCopied ? 'Copied!' : 'Copy URL'}
              className="flex h-6 w-6 items-center justify-center rounded-xs text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--surface-subtle)] transition-colors cursor-pointer"
            >
              {isCopied ? <Check className="h-3 w-3 text-emerald-500" /> : <Copy className="h-3 w-3" />}
            </button>
          )}

          {resource.url && (
            <a
              href={resource.url}
              target="_blank"
              rel="noopener noreferrer"
              title="Open in new window"
              className="flex h-6 w-6 items-center justify-center rounded-xs text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--surface-subtle)] transition-colors cursor-pointer"
            >
              <ExternalLink className="h-3 w-3" />
            </a>
          )}

          {onMove && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onMove(resource);
              }}
              title="Move to folder"
              className="flex h-6 w-6 items-center justify-center rounded-xs text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--surface-subtle)] transition-colors cursor-pointer"
            >
              <FolderInput className="h-3 w-3" />
            </button>
          )}

          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <button
                type="button"
                title="More actions"
                className="flex h-6 w-6 items-center justify-center rounded-xs text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--surface-subtle)] transition-colors cursor-pointer"
              >
                <MoreVertical className="h-3 w-3" />
              </button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-44">
              {onEdit && (
                <DropdownMenuItem onClick={() => onEdit(resource)}>
                  <Pencil className="h-3.5 w-3.5 mr-2 text-[var(--text-muted)]" />
                  <span>Edit details</span>
                </DropdownMenuItem>
              )}
              {resource.url && (
                <DropdownMenuItem onClick={handleCopyUrl}>
                  <Copy className="h-3.5 w-3.5 mr-2 text-[var(--text-muted)]" />
                  <span>Copy URL</span>
                </DropdownMenuItem>
              )}
              {onMove && (
                <DropdownMenuItem onClick={() => onMove(resource)}>
                  <FolderInput className="h-3.5 w-3.5 mr-2 text-[var(--text-muted)]" />
                  <span>Move to...</span>
                </DropdownMenuItem>
              )}
              {onDelete && (
                <>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem
                    onClick={() => onDelete(resource)}
                    className="text-rose-500 focus:text-rose-500 focus:bg-rose-500/10"
                  >
                    <Trash2 className="h-3.5 w-3.5 mr-2" />
                    <span>Delete</span>
                  </DropdownMenuItem>
                </>
              )}
            </DropdownMenuContent>
          </DropdownMenu>
        </div>

        {/* Date pinned to most right side */}
        <span className="font-mono text-[11px] text-[var(--text-muted)] min-w-[70px] text-right">
          {formatRelativeTime(resource.createdAt)}
        </span>
      </div>
    </div>
  );
}
