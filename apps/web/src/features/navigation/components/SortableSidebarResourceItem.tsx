import React from 'react';
import { useSortable } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import {
  ExternalLink,
  Download,
  Eye,
  MoreVertical,
  Pencil,
  Copy,
  FolderInput,
  Trash2,
  Moon,
  Zap,
  X,
} from 'lucide-react';
import {
  resolveMediaUrl,
  getResourceDomainOrBadge,
  type ResourceItem,
} from '../../../lib/api';
import { DomainFavicon } from '../../../components/ui/DomainFavicon';
import type { WorkspaceTab } from '../../browser/types';

export interface SortableSidebarResourceItemProps {
  resource: ResourceItem;
  isSelected: boolean;
  isMenuOpen: boolean;
  associatedTab?: WorkspaceTab;
  onInactivateTab?: (tabId: string) => void;
  onInactivateOtherTabs?: (tabId: string) => void;
  onCloseTab?: (tabId: string) => void;
  isGroupingTarget?: boolean;
  isDisplacementFrozen?: boolean;
  onSelectResource: (resource: ResourceItem) => void;
  setActiveMenuResourceId: React.Dispatch<React.SetStateAction<string | null>>;
  onEditResource?: (resource: ResourceItem) => void;
  onMoveResource?: (resource: ResourceItem) => void;
  onDeleteResource?: (resource: ResourceItem) => void;
  copiedId: string | null;
  setCopiedId: React.Dispatch<React.SetStateAction<string | null>>;
}

export function SortableSidebarResourceItem({
  resource,
  isSelected,
  isMenuOpen,
  associatedTab,
  onInactivateTab,
  onInactivateOtherTabs,
  onCloseTab,
  isGroupingTarget = false,
  isDisplacementFrozen = false,
  onSelectResource,
  setActiveMenuResourceId,
  onEditResource,
  onMoveResource,
  onDeleteResource,
  copiedId,
  setCopiedId,
}: SortableSidebarResourceItemProps) {
  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({
    id: resource.id,
    data: {
      type: 'sidebar-resource',
      resource,
    },
  });

  // Freeze sortable displacement when grouping is active or displacement is frozen (70/15/15 rule)
  const shouldFreeze = isGroupingTarget || isDisplacementFrozen;
  const style: React.CSSProperties = {
    transform: shouldFreeze ? undefined : CSS.Translate.toString(transform),
    transition: isGroupingTarget ? 'all 150ms cubic-bezier(0.2, 0, 0, 1)' : transition,
  };

  const faviconUrl = resource.metadata?.favicon as string | undefined;
  const isImage = resource.type === 'IMAGE';
  const imageUrl = isImage ? resolveMediaUrl(resource) : null;

  const isUrlResource = resource.type === 'URL' && Boolean(resource.url);
  const isIdle = isUrlResource && !isSelected && (!associatedTab || associatedTab.isHibernated);
  const domainBadge = getResourceDomainOrBadge(resource);

  return (
    <div
      ref={setNodeRef}
      style={style}
      {...attributes}
      {...listeners}
      onClick={() => onSelectResource(resource)}
      className={`group relative flex items-center justify-between rounded-lg px-2 py-1.5 text-xs transition-all touch-none select-none cursor-pointer ${
        isDragging ? 'opacity-30' : ''
      } ${
        isMenuOpen ? 'z-30' : ''
      } ${
        isGroupingTarget
          ? 'ring-2 ring-[var(--primary)] bg-[var(--primary-soft)] text-[var(--primary)] scale-[1.02] z-20'
          : isSelected
            ? 'bg-[var(--primary-soft)] text-[var(--primary)] font-semibold'
            : isIdle
              ? 'text-[var(--text-muted)] opacity-85 hover:opacity-100 hover:bg-[var(--surface-hover)]'
              : 'text-[var(--text-secondary)] hover:bg-[var(--surface-hover)] hover:text-[var(--text-primary)] font-medium'
      }`}
    >
      <div className="flex min-w-0 flex-1 items-center gap-2" title={resource.title}>
        <div className="relative flex h-4 w-4 shrink-0 items-center justify-center rounded overflow-hidden">
          <DomainFavicon
            url={resource.url}
            domain={domainBadge}
            favicon={faviconUrl}
            type={resource.type}
            size={14}
          />
          {isIdle && (
            <span
              title="Inactive in memory"
              className="absolute -bottom-1 -right-1 flex h-2.5 w-2.5 items-center justify-center rounded-full bg-[var(--surface)] text-amber-500 shadow-xs"
            >
              <Moon className="h-2 w-2 fill-current" />
            </span>
          )}
        </div>
        <span className="truncate text-xs flex-1">{resource.title}</span>
        {isIdle && (
          <span
            title="Inactive in memory"
            className="flex items-center gap-0.5 text-[9px] font-medium text-amber-600 dark:text-amber-400 bg-amber-500/10 px-1 py-0.2 rounded shrink-0"
          >
            <Moon className="h-2 w-2" />
            <span>idle</span>
          </span>
        )}
        {isGroupingTarget && (
          <span className="ml-auto mr-1 text-[10px] font-semibold text-[var(--primary)] bg-[var(--primary)]/10 rounded px-1.5 py-0.5">
            Group into folder
          </span>
        )}
      </div>

      {/* Resource Actions */}
      {!isGroupingTarget && (
        <div
          className={`absolute inset-y-0 right-0 flex items-center gap-0.5 pl-8 pr-1.5 rounded-r-lg transition-all duration-150 ${
            isSelected
              ? 'bg-gradient-to-r from-transparent via-[var(--surface)]/90 to-[var(--surface)]'
              : 'bg-gradient-to-r from-transparent via-[var(--surface-hover)]/90 to-[var(--surface-hover)]'
          } ${
            isMenuOpen
              ? 'opacity-100 pointer-events-auto z-20'
              : 'opacity-0 group-hover:opacity-100 pointer-events-none group-hover:pointer-events-auto z-10'
          }`}
        >
          {isUrlResource && resource.url && (
            <a
              href={resource.url}
              target="_blank"
              rel="noopener noreferrer"
              onClick={(e) => e.stopPropagation()}
              title="Open external link"
              className="flex h-5 w-5 items-center justify-center rounded text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--surface-hover)] transition-colors"
            >
              <ExternalLink className="h-3 w-3" />
            </a>
          )}

          {imageUrl && (
            <a
              href={imageUrl}
              download={resource.title || 'image'}
              onClick={(e) => e.stopPropagation()}
              title="Download image"
              className="flex h-5 w-5 items-center justify-center rounded text-[var(--text-muted)] hover:text-emerald-500 hover:bg-[var(--surface-hover)] transition-colors"
            >
              <Download className="h-3 w-3" />
            </a>
          )}

          {(resource.type === 'TEXT' || isImage) && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onSelectResource(resource);
              }}
              title={isImage ? 'Inspect image in canvas' : 'Preview note in canvas'}
              className={`flex h-5 w-5 items-center justify-center rounded transition-colors cursor-pointer ${
                isImage
                  ? 'text-[var(--text-muted)] hover:text-emerald-500 hover:bg-emerald-500/10'
                  : 'text-[var(--text-muted)] hover:text-purple-500 hover:bg-purple-500/10'
              }`}
            >
              <Eye className="h-3 w-3" />
            </button>
          )}

          {/* More menu */}
          <div
            className="relative"
            data-menu-container="true"
            onPointerDown={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                setActiveMenuResourceId((prev) => (prev === resource.id ? null : resource.id));
              }}
              title="More options"
              className={`flex h-5 w-5 items-center justify-center rounded transition-colors cursor-pointer ${
                isMenuOpen
                  ? 'bg-[var(--surface-hover)] text-[var(--text-primary)]'
                  : 'text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--surface-hover)]'
              }`}
            >
              <MoreVertical className="h-3 w-3" />
            </button>

            {isMenuOpen && (
              <div
                className="absolute right-0 top-7 z-50 w-48 rounded-lg border border-[var(--border)] bg-[var(--surface)] p-1 shadow-lg animate-in fade-in zoom-in-95 duration-100"
                onClick={(e) => e.stopPropagation()}
              >
                {onEditResource && (
                  <button
                    type="button"
                    onClick={() => {
                      setActiveMenuResourceId(null);
                      onEditResource(resource);
                    }}
                    className="flex w-full items-center gap-2 rounded px-2 py-1 text-left text-xs whitespace-nowrap text-[var(--text-primary)] hover:bg-[var(--surface-hover)] transition-colors cursor-pointer"
                  >
                    <Pencil className="h-3 w-3 shrink-0 text-[var(--text-muted)]" />
                    <span>Edit details</span>
                  </button>
                )}

                {resource.url && (
                  <button
                    type="button"
                    onClick={() => {
                      navigator.clipboard.writeText(resource.url ?? '');
                      setCopiedId(resource.id);
                      setTimeout(() => setCopiedId(null), 2000);
                      setActiveMenuResourceId(null);
                    }}
                    className="flex w-full items-center gap-2 rounded px-2 py-1 text-left text-xs whitespace-nowrap text-[var(--text-primary)] hover:bg-[var(--surface-hover)] transition-colors cursor-pointer"
                  >
                    <Copy className="h-3 w-3 shrink-0 text-[var(--text-muted)]" />
                    <span>{copiedId === resource.id ? 'Copied URL!' : 'Copy link'}</span>
                  </button>
                )}

                {associatedTab && onInactivateTab && (
                  associatedTab.isHibernated ? (
                    <button
                      type="button"
                      onClick={() => {
                        setActiveMenuResourceId(null);
                        onSelectResource(resource);
                      }}
                      className="flex w-full items-center gap-2 rounded px-2 py-1 text-left text-xs whitespace-nowrap text-[var(--text-primary)] hover:bg-[var(--surface-hover)] transition-colors cursor-pointer"
                    >
                      <Zap className="h-3 w-3 shrink-0 text-emerald-500" />
                      <span>Wake up tab</span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => {
                        setActiveMenuResourceId(null);
                        onInactivateTab(associatedTab.id);
                      }}
                      className="flex w-full items-center gap-2 rounded px-2 py-1 text-left text-xs whitespace-nowrap text-[var(--text-primary)] hover:bg-[var(--surface-hover)] transition-colors cursor-pointer"
                    >
                      <Moon className="h-3 w-3 shrink-0 text-[var(--text-muted)]" />
                      <span>Inactivate tab</span>
                    </button>
                  )
                )}

                {associatedTab && onInactivateOtherTabs && (
                  <button
                    type="button"
                    onClick={() => {
                      setActiveMenuResourceId(null);
                      onInactivateOtherTabs(associatedTab.id);
                    }}
                    className="flex w-full items-center gap-2 rounded px-2 py-1 text-left text-xs whitespace-nowrap text-[var(--text-primary)] hover:bg-[var(--surface-hover)] transition-colors cursor-pointer"
                  >
                    <Moon className="h-3 w-3 shrink-0 text-[var(--text-muted)]" />
                    <span>Inactivate other tabs</span>
                  </button>
                )}

                {associatedTab && onCloseTab && (
                  <button
                    type="button"
                    onClick={() => {
                      setActiveMenuResourceId(null);
                      onCloseTab(associatedTab.id);
                    }}
                    className="flex w-full items-center gap-2 rounded px-2 py-1 text-left text-xs whitespace-nowrap text-[var(--text-muted)] hover:bg-[var(--surface-hover)] hover:text-[var(--text-primary)] transition-colors cursor-pointer"
                  >
                    <X className="h-3 w-3 shrink-0" />
                    <span>Close tab session</span>
                  </button>
                )}

                {onMoveResource && (
                  <button
                    type="button"
                    onClick={() => {
                      setActiveMenuResourceId(null);
                      onMoveResource(resource);
                    }}
                    className="flex w-full items-center gap-2 rounded px-2 py-1 text-left text-xs whitespace-nowrap text-[var(--text-primary)] hover:bg-[var(--surface-hover)] transition-colors cursor-pointer"
                  >
                    <FolderInput className="h-3 w-3 shrink-0 text-[var(--text-muted)]" />
                    <span>Move</span>
                  </button>
                )}

                {onDeleteResource && (
                  <>
                    <div className="my-1 border-t border-[var(--border)]" />
                    <button
                      type="button"
                      onClick={() => {
                        setActiveMenuResourceId(null);
                        onDeleteResource(resource);
                      }}
                      className="flex w-full items-center gap-2 rounded px-2 py-1 text-left text-xs whitespace-nowrap text-red-500 hover:bg-red-500/10 transition-colors cursor-pointer"
                    >
                      <Trash2 className="h-3 w-3 shrink-0" />
                      <span>Delete</span>
                    </button>
                  </>
                )}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
