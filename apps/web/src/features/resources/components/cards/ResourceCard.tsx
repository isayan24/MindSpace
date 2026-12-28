import { useState } from 'react';
import { extractNotePreviewText } from '../../../notepad/utils/noteDocument';
import {
  resolveMediaUrl,
  getFileExtension,
  getResourceDomainOrBadge,
  type ResourceItem,
} from '../../../../lib/api';
import { formatRelativeTime } from '../../../../lib/date';
import { DomainFavicon } from '../../../../components/ui/DomainFavicon';
import { ResourceHeadlinesRow } from './ResourceHeadlinesRow';
import { ResourceListItem } from './ResourceListItem';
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
  FileText,
  File,
  Globe,
} from 'lucide-react';
import {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
} from '../../../../components/ui/dropdown-menu';

export type ResourceCardViewMode = 'headlines' | 'list' | 'cards' | 'grid' | 'document' | 'canvas';

export interface ResourceCardProps {
  resource: ResourceItem;
  viewMode?: ResourceCardViewMode;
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

export function ResourceCard({
  resource,
  viewMode = 'cards',
  isSelected = false,
  onToggleSelect,
  onClick,
  onEdit,
  onMove,
  onDelete,
  dragHandleProps,
  isDragging = false,
  isOverlay = false,
}: ResourceCardProps) {
  const [isCopied, setIsCopied] = useState(false);
  const [imageError, setImageError] = useState(false);

  // 1. Headlines View (Ultra-dense 1-line power-user row)
  if (viewMode === 'headlines') {
    return (
      <ResourceHeadlinesRow
        resource={resource}
        isSelected={isSelected}
        onToggleSelect={onToggleSelect}
        onClick={onClick}
        onEdit={onEdit}
        onMove={onMove}
        onDelete={onDelete}
        dragHandleProps={dragHandleProps}
        isDragging={isDragging}
        isOverlay={isOverlay}
      />
    );
  }

  // 2. Compact List View
  if (viewMode === 'list') {
    return (
      <ResourceListItem
        resource={resource}
        isSelected={isSelected}
        onToggleSelect={onToggleSelect}
        onClick={onClick}
        onEdit={onEdit}
        onMove={onMove}
        onDelete={onDelete}
        dragHandleProps={dragHandleProps}
        isDragging={isDragging}
        isOverlay={isOverlay}
      />
    );
  }

  // 3. Cards View (High-Craft Refined Grid Card)
  const isText = resource.type === 'TEXT';
  const isImage = resource.type === 'IMAGE';
  const isFile = resource.type === 'FILE';
  const fileExt = getFileExtension(resource);
  const imageUrl = isImage ? resolveMediaUrl(resource) : null;
  const ogImage = resource.metadata?.ogImage as string | undefined;

  const isYoutube = !!(
    resource.url && (resource.url.includes('youtube.com') || resource.url.includes('youtu.be'))
  );

  let youtubeThumbnail: string | null = null;
  if (isYoutube && resource.url) {
    try {
      const parsed = new URL(resource.url);
      const vid = parsed.searchParams.get('v') || (parsed.hostname.includes('youtu.be') ? parsed.pathname.slice(1) : null);
      if (vid) {
        youtubeThumbnail = `https://img.youtube.com/vi/${vid}/mqdefault.jpg`;
      }
    } catch {}
  }

  const thumbnail = imageUrl || youtubeThumbnail || ogImage;

  const domain = getResourceDomainOrBadge(resource);

  const plainText = isText && resource.textContent
    ? extractNotePreviewText(resource.textContent, 240)
    : '';

  const handleCopyUrl = async (e: React.MouseEvent) => {
    e.stopPropagation();
    const textToCopy = resource.url || plainText || imageUrl;
    if (!textToCopy) return;
    try {
      await navigator.clipboard.writeText(textToCopy);
      setIsCopied(true);
      setTimeout(() => setIsCopied(false), 2000);
    } catch {
      // Ignore clipboard error
    }
  };

  const previewSnippet = resource.description || plainText || '';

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
      className={`group relative flex flex-col justify-between overflow-hidden rounded-card border bg-[var(--surface)] shadow-surface transition-colors cursor-pointer select-none w-full h-[280px] ${
        isSelected
          ? 'border-[var(--primary)] bg-[var(--primary-soft)]'
          : isDragging
            ? 'opacity-30 border-[var(--border)]'
            : isOverlay
              ? 'border-[var(--primary)]'
              : 'border-[var(--border)] hover:border-[var(--primary)] hover:bg-[var(--surface-hover)]'
      }`}
    >
      {/* Selection Checkbox Overlay */}
      <div
        onClick={(e) => {
          e.stopPropagation();
          onToggleSelect?.(e);
        }}
        className={`absolute top-2.5 left-2.5 z-20 transition-opacity duration-150 ${
          isSelected ? 'opacity-100' : 'opacity-0 group-hover:opacity-100'
        }`}
        title={isSelected ? 'Deselect resource' : 'Select resource'}
      >
        <div
          className={`flex h-4.5 w-4.5 items-center justify-center rounded-badge border transition-colors cursor-pointer ${
            isSelected
              ? 'bg-[var(--primary)] border-[var(--primary)] text-[var(--on-primary)]'
              : 'border-white/60 bg-black/60 backdrop-blur-xs hover:border-white text-transparent'
          }`}
        >
          <Check className={`h-3 w-3 stroke-[3] ${isSelected ? 'text-[var(--on-primary)]' : 'opacity-0'}`} />
        </div>
      </div>
      {/* Visual Header / Thumbnail Banner - Exact 136px height */}
      {thumbnail && !imageError ? (
        <div className="relative h-[136px] w-full shrink-0 overflow-hidden border-b border-[var(--border-subtle)] bg-[var(--surface-subtle)]">
          <img
            src={thumbnail}
            alt=""
            draggable={false}
            loading="lazy"
            onError={() => setImageError(true)}
            className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-103"
          />

          {isYoutube && (
            <div className="absolute inset-0 flex items-center justify-center bg-black/25">
              <div className="flex h-9 w-9 items-center justify-center rounded-full bg-black/60 backdrop-blur-xs text-white">
                <Play className="h-4 w-4 fill-white ml-0.5" />
              </div>
            </div>
          )}

          {/* Miniature Domain Pill Overlay in Bottom Right */}
          {domain && (
            <div className="absolute bottom-2 right-2 flex items-center gap-1 rounded-xs bg-black/70 backdrop-blur-xs px-1.5 py-0.5 font-mono text-[9.5px] text-zinc-300 border border-white/10 shadow-xs">
              <DomainFavicon
                url={resource.url}
                domain={domain}
                favicon={(resource.metadata as any)?.favicon}
                type={resource.type}
                size={11}
              />
              <span className="truncate max-w-[90px]">{domain}</span>
            </div>
          )}
        </div>
      ) : isText ? (
        <div className="relative h-[136px] w-full shrink-0 overflow-hidden border-b border-[var(--border-subtle)] bg-[var(--surface-subtle)]/60 p-3 flex flex-col justify-between select-none">
          <div className="space-y-1 overflow-hidden">
            <div className="flex items-center gap-1.5 mb-1 text-[var(--text-muted)]">
              <FileText className="h-3.5 w-3.5" />
              <span className="font-mono text-[10px] uppercase tracking-wider font-semibold">Note</span>
            </div>
            <p className="line-clamp-3 font-mono text-[11px] text-[var(--text-secondary)] leading-relaxed opacity-85 select-none">
              {plainText || 'Empty note...'}
            </p>
          </div>
          <div className="font-mono text-[9.5px] text-[var(--text-muted)] truncate pt-1 border-t border-[var(--border-subtle)]/50">
            {plainText ? `${plainText.length} chars` : 'Empty'}
          </div>
        </div>
      ) : isFile ? (
        <div className="relative h-[136px] w-full shrink-0 overflow-hidden border-b border-[var(--border-subtle)] bg-[var(--surface-subtle)]/60 p-3.5 flex flex-col justify-between select-none">
          <div className="flex items-center justify-between">
            <span className="flex h-5 items-center px-1.5 font-mono text-[9.5px] font-bold uppercase rounded border bg-[var(--surface)] text-[var(--primary)] border-[var(--border)] shadow-2xs">
              {fileExt}
            </span>
            <File className="h-4 w-4 text-[var(--text-muted)]" />
          </div>
          <div className="space-y-1">
            <p className="line-clamp-2 text-xs font-semibold text-[var(--text-primary)]">
              {resource.title}
            </p>
            <p className="text-[10px] text-[var(--text-muted)] truncate">
              {(resource.metadata?.originalFilename as string) || `${fileExt} file`}
            </p>
          </div>
        </div>
      ) : (
        /* Fallback branded cover for links without thumbnail images (ChatGPT, Grok, etc.) */
        <div className="relative h-[136px] w-full shrink-0 overflow-hidden border-b border-[var(--border-subtle)] bg-gradient-to-b from-[var(--surface-subtle)] to-[var(--surface)] p-3 flex flex-col items-center justify-center select-none group-hover:from-[var(--surface-hover)] transition-colors">
          <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_center,var(--primary)/5%,transparent_70%)] pointer-events-none" />
          <div className="relative flex h-12 w-12 items-center justify-center rounded-xl border border-[var(--border)] bg-[var(--surface)] shadow-xs transition-transform duration-200 group-hover:scale-105">
            <DomainFavicon
              url={resource.url}
              domain={domain}
              favicon={(resource.metadata as any)?.favicon}
              type={resource.type}
              size={26}
            />
          </div>
          {domain && (
            <div className="mt-2.5 flex items-center gap-1 rounded-full border border-[var(--border-subtle)] bg-[var(--surface)]/80 px-2 py-0.5 font-mono text-[10px] text-[var(--text-muted)] shadow-2xs">
              <Globe className="h-2.5 w-2.5 opacity-60" />
              <span className="truncate max-w-[120px]">{domain}</span>
            </div>
          )}
        </div>
      )}

      {/* Card Content Block - Exact 144px height */}
      <div className="flex flex-1 flex-col justify-between p-3 min-w-0 h-[144px]">
        <div className="space-y-1.5 min-w-0">
          {/* Top meta: Domain / Favicon + Drag Handle */}
          <div className="flex items-center justify-between gap-2 h-5">
            <div className="flex items-center gap-1.5 min-w-0">
              <DomainFavicon
                url={resource.url}
                domain={domain}
                favicon={(resource.metadata as any)?.favicon}
                type={resource.type}
                size={13}
              />
              {domain && (
                <span className="font-mono text-[10.5px] text-[var(--text-muted)] truncate max-w-[180px]">
                  {domain}
                </span>
              )}
            </div>

            <div
              title="Drag to move or reorder"
              className="flex h-5 w-4 items-center justify-center opacity-0 group-hover:opacity-60 hover:opacity-100 transition-opacity cursor-grab active:cursor-grabbing text-[var(--text-muted)] shrink-0"
            >
              <GripVertical className="h-3.5 w-3.5" />
            </div>
          </div>

          {/* Title - Line clamp 2 with fixed height */}
          <h3 className="line-clamp-2 text-xs font-semibold leading-snug text-[var(--text-primary)] group-hover:text-[var(--primary)] transition-colors h-[32px] overflow-hidden">
            {resource.title || 'Untitled Save'}
          </h3>

          {/* Description snippet - Line clamp 1 with fixed height */}
          {previewSnippet ? (
            <p className="line-clamp-1 text-[11px] text-[var(--text-secondary)] leading-relaxed h-[18px] overflow-hidden">
              {previewSnippet}
            </p>
          ) : (
            <div className="h-[18px]" />
          )}
        </div>

        {/* Footer: Relative Date + Action Buttons */}
        <div className="flex items-center justify-between border-t border-[var(--border-subtle)] pt-2 mt-auto h-7">
          <span className="font-mono text-[10.5px] text-[var(--text-muted)]">
            {formatRelativeTime(resource.createdAt)}
          </span>

          {/* Action strip */}
          <div
            onClick={(e) => e.stopPropagation()}
            className="flex items-center gap-1"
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
        </div>
      </div>
    </div>
  );
}
