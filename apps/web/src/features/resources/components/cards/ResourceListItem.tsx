import { useState } from 'react';
import { extractNotePreviewText } from '../../../notepad/utils/noteDocument';
import {
  resolveMediaUrl,
  getResourceDomainOrBadge,
  type ResourceItem,
} from '../../../../lib/api';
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
  Play,
  GripVertical,
} from 'lucide-react';
import {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
} from '../../../../components/ui/dropdown-menu';

export interface ResourceListItemProps {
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

export function ResourceListItem({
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
}: ResourceListItemProps) {
  const [isCopied, setIsCopied] = useState(false);
  const [imageError, setImageError] = useState(false);

  const isImage = resource.type === 'IMAGE';
  const imageUrl = isImage ? resolveMediaUrl(resource) : null;
  const ogImage = resource.metadata?.ogImage as string | undefined;

  const isYoutube = !!(
    resource.url && (resource.url.includes('youtube.com') || resource.url.includes('youtu.be'))
  );

  let youtubeThumbnail: string | null = null;
  if (isYoutube && resource.url) {
    try {
      const parsed = new URL(resource.url);
      const vid =
        parsed.searchParams.get('v') ||
        (parsed.hostname.includes('youtu.be') ? parsed.pathname.slice(1) : null);
      if (vid) {
        youtubeThumbnail = `https://img.youtube.com/vi/${vid}/mqdefault.jpg`;
      }
    } catch {}
  }

  const thumbnail = imageUrl || youtubeThumbnail || ogImage;
  const hasThumbnail = !!thumbnail && !imageError;

  const domain = getResourceDomainOrBadge(resource);

  const handleCopyUrl = async (e: React.MouseEvent) => {
    e.stopPropagation();
    const textToCopy =
      resource.url ||
      (resource.type === 'TEXT'
        ? extractNotePreviewText(resource.textContent, 100000)
        : resource.textContent) ||
      imageUrl;
    if (!textToCopy) return;
    try {
      await navigator.clipboard.writeText(textToCopy);
      setIsCopied(true);
      setTimeout(() => setIsCopied(false), 2000);
    } catch {
      // Ignore clipboard error
    }
  };

  const previewText =
    resource.description ||
    (resource.type === 'TEXT' ? extractNotePreviewText(resource.textContent, 200) : resource.textContent) ||
    '';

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
      className={`group relative flex items-center justify-between gap-3 border-b border-[var(--border-subtle)] px-3 py-2 text-xs transition-colors select-none cursor-pointer ${
        isSelected
          ? 'bg-[var(--primary)]/10 border-l-2 border-l-[var(--primary)]'
          : isDragging
            ? 'opacity-40 bg-[var(--surface-hover)]'
            : isOverlay
              ? 'bg-[var(--surface)] shadow-md border border-[var(--border)] rounded-md opacity-95'
              : 'hover:bg-[var(--surface-hover)]'
      }`}
    >
      {/* Checkbox */}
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
      {/* Left: Thumbnail Preview (left-most) with drag overlay on hover, Title, Description snippet */}
      <div className="flex items-center gap-3 min-w-0 flex-1">
        {/* Enriched 80x56 Thumbnail Container (Left-most) */}
        <div className="relative h-14 w-20 shrink-0 overflow-hidden rounded-md border border-[var(--border)] bg-[var(--surface-subtle)] flex items-center justify-center select-none shadow-2xs group/thumb">
          {hasThumbnail ? (
            <>
              <img
                src={thumbnail}
                alt=""
                draggable={false}
                onError={() => setImageError(true)}
                className="h-full w-full object-cover transition-transform duration-200 group-hover:scale-105"
              />
              {isYoutube && (
                <div className="absolute inset-0 flex items-center justify-center bg-black/25">
                  <div className="flex h-5 w-5 items-center justify-center rounded-full bg-black/75 text-white backdrop-blur-xs shadow-xs">
                    <Play className="h-2.5 w-2.5 fill-white text-white ml-0.5" />
                  </div>
                </div>
              )}
              {/* Bottom-right Domain Favicon Chip */}
              <div className="absolute bottom-1 right-1 flex h-4 w-4 items-center justify-center rounded-xs bg-[var(--surface)]/90 backdrop-blur-xs p-0.5 shadow-xs border border-[var(--border-subtle)]">
                <DomainFavicon
                  url={resource.url}
                  domain={domain}
                  favicon={(resource.metadata as any)?.favicon}
                  type={resource.type}
                  size={12}
                />
              </div>
            </>
          ) : (
            <div className="flex items-center justify-center text-[var(--text-muted)]">
              <DomainFavicon
                url={resource.url}
                domain={domain}
                favicon={(resource.metadata as any)?.favicon}
                type={resource.type}
                size={22}
              />
            </div>
          )}

          {/* Drag handle overlay on thumbnail: reveals when hovering resource */}
          <div
            title="Drag to move or reorder"
            className="absolute inset-0 z-20 flex items-center justify-center bg-black/55 backdrop-blur-[1px] opacity-0 group-hover:opacity-100 transition-opacity cursor-grab active:cursor-grabbing text-white"
          >
            <GripVertical className="h-4 w-4 drop-shadow-sm" />
          </div>
        </div>

        {/* Text Details Column */}
        <div className="min-w-0 flex-1 space-y-0.5">
          <div className="flex items-center gap-2">
            <span className="font-medium text-[var(--text-primary)] group-hover:text-[var(--primary)] transition-colors truncate">
              {resource.title || 'Untitled Save'}
            </span>
            {domain && (
              <span className="shrink-0 font-mono text-[10.5px] text-[var(--text-muted)] bg-[var(--surface-subtle)] border border-[var(--border-subtle)] px-1.5 py-0.2 rounded-xs">
                {domain}
              </span>
            )}
          </div>

          {previewText && (
            <p className="line-clamp-1 text-[11.5px] text-[var(--text-secondary)] leading-relaxed">
              {previewText}
            </p>
          )}
        </div>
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
