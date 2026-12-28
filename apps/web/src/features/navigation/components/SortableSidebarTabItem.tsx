import React, { useState } from 'react';
import { useSortable } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import {
  Globe,
  Moon,
  Zap,
  MoreVertical,
  Copy,
  Check,
  FolderInput,
  X,
  Bookmark,
} from 'lucide-react';
import type { WorkspaceTab } from '../../browser/types';

export interface SortableSidebarTabItemProps {
  tab: WorkspaceTab;
  isActive: boolean;
  isMenuOpen: boolean;
  onSelectTab: (tabId: string) => void;
  onCloseTab: (tabId: string) => void;
  onInactivateTab: (tabId: string) => void;
  onInactivateOtherTabs: (tabId: string) => void;
  onSaveToFolder?: (tab: WorkspaceTab) => void;
  setActiveMenuTabId: (id: string | null) => void;
}

export function SortableSidebarTabItem({
  tab,
  isActive,
  isMenuOpen,
  onSelectTab,
  onCloseTab,
  onInactivateTab,
  onInactivateOtherTabs,
  onSaveToFolder,
  setActiveMenuTabId,
}: SortableSidebarTabItemProps) {
  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({
    id: tab.id,
    data: {
      type: 'workspace-tab',
      tab,
    },
  });

  const [isCopied, setIsCopied] = useState(false);

  const style: React.CSSProperties = {
    transform: CSS.Translate.toString(transform),
    transition,
  };

  const handleContextMenu = (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setActiveMenuTabId(tab.id);
  };

  const handleCopy = async (e: React.MouseEvent) => {
    e.stopPropagation();
    try {
      await navigator.clipboard.writeText(tab.url);
      setIsCopied(true);
      setTimeout(() => setIsCopied(false), 1500);
    } catch {
      // Ignore
    }
    setActiveMenuTabId(null);
  };

  return (
    <div
      ref={setNodeRef}
      style={style}
      {...attributes}
      {...listeners}
      onClick={() => onSelectTab(tab.id)}
      onContextMenu={handleContextMenu}
      className={`group relative flex items-center justify-between rounded-lg px-2 py-1.5 text-xs transition-all touch-none select-none cursor-pointer ${
        isDragging ? 'opacity-30' : ''
      } ${
        isActive
          ? 'bg-[var(--primary-soft)] text-[var(--primary)] font-semibold shadow-xs'
          : tab.isHibernated
          ? 'text-[var(--text-muted)] opacity-75 hover:opacity-100 hover:bg-[var(--surface-hover)]'
          : 'text-[var(--text-secondary)] hover:bg-[var(--surface-hover)] hover:text-[var(--text-primary)] font-medium'
      }`}
    >
      <div className="flex min-w-0 flex-1 items-center gap-2" title={tab.title || tab.url}>
        <div className="relative flex h-4 w-4 shrink-0 items-center justify-center rounded overflow-hidden">
          {tab.favicon ? (
            <img src={tab.favicon} alt="" className="h-3.5 w-3.5 object-contain" />
          ) : (
            <Globe
              className={`h-3.5 w-3.5 transition-colors ${
                isActive
                  ? 'text-[var(--primary)]'
                  : tab.isHibernated
                  ? 'text-amber-500/70'
                  : 'text-[var(--text-muted)]'
              }`}
            />
          )}
          {tab.isHibernated && (
            <span
              title="Hibernated to save memory"
              className="absolute -bottom-1 -right-1 flex h-2.5 w-2.5 items-center justify-center rounded-full bg-[var(--surface)] text-amber-500 shadow-xs"
            >
              <Moon className="h-2 w-2 fill-current" />
            </span>
          )}
        </div>

        <span className="truncate text-xs flex-1">
          {tab.title || 'New Tab'}
        </span>

        {tab.resourceId && (
          <span
            title="Saved resource tab"
            className="flex items-center text-[9px] font-medium text-emerald-600 dark:text-emerald-400 bg-emerald-500/10 px-1 py-0.5 rounded shrink-0"
          >
            <Bookmark className="h-2.5 w-2.5" />
          </span>
        )}

        {tab.isHibernated && (
          <span
            title="Suspended to free memory"
            className="flex items-center gap-0.5 text-[9px] font-medium text-amber-600 dark:text-amber-400 bg-amber-500/10 px-1 py-0.2 rounded shrink-0"
          >
            <Moon className="h-2 w-2" />
            <span>idle</span>
          </span>
        )}
      </div>

      {/* Hover & Menu Actions */}
      <div
        className={`absolute inset-y-0 right-0 flex items-center gap-0.5 pl-6 pr-1.5 rounded-r-lg transition-all duration-150 ${
          isActive
            ? 'bg-gradient-to-r from-transparent via-[var(--surface)]/90 to-[var(--surface)]'
            : 'bg-gradient-to-r from-transparent via-[var(--surface-hover)]/90 to-[var(--surface-hover)]'
        } ${
          isMenuOpen
            ? 'opacity-100 pointer-events-auto z-20'
            : 'opacity-0 group-hover:opacity-100 pointer-events-none group-hover:pointer-events-auto z-10'
        }`}
      >
        {/* More Options Menu Button */}
        <div className="relative" data-menu-container="true">
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              setActiveMenuTabId(isMenuOpen ? null : tab.id);
            }}
            title="Tab options"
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
              className="absolute right-0 top-7 z-50 w-44 rounded-lg border border-[var(--border)] bg-[var(--surface)] p-1 shadow-lg animate-in fade-in zoom-in-95 duration-100"
              onClick={(e) => e.stopPropagation()}
            >
              {tab.isHibernated ? (
                <button
                  type="button"
                  onClick={() => {
                    setActiveMenuTabId(null);
                    onSelectTab(tab.id);
                  }}
                  className="flex w-full items-center gap-1.5 rounded px-2 py-1 text-xs text-[var(--text-primary)] hover:bg-[var(--surface-hover)] transition-colors cursor-pointer"
                >
                  <Zap className="h-3 w-3 text-emerald-500" />
                  <span>Wake up tab</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    setActiveMenuTabId(null);
                    onInactivateTab(tab.id);
                  }}
                  className="flex w-full items-center gap-1.5 rounded px-2 py-1 text-xs text-[var(--text-primary)] hover:bg-[var(--surface-hover)] transition-colors cursor-pointer"
                >
                  <Moon className="h-3 w-3 text-amber-500" />
                  <span>Inactivate tab</span>
                </button>
              )}

              <button
                type="button"
                onClick={() => {
                  setActiveMenuTabId(null);
                  onInactivateOtherTabs(tab.id);
                }}
                className="flex w-full items-center gap-1.5 rounded px-2 py-1 text-xs text-[var(--text-primary)] hover:bg-[var(--surface-hover)] transition-colors cursor-pointer"
              >
                <Moon className="h-3 w-3 text-[var(--text-muted)]" />
                <span>Inactivate other tabs</span>
              </button>

              {tab.resourceId ? (
                <div className="flex w-full items-center gap-1.5 rounded px-2 py-1 text-xs text-emerald-600 dark:text-emerald-400 bg-emerald-500/10">
                  <Bookmark className="h-3 w-3" />
                  <span>Saved in workspace</span>
                </div>
              ) : onSaveToFolder && (
                <button
                  type="button"
                  onClick={() => {
                    setActiveMenuTabId(null);
                    onSaveToFolder(tab);
                  }}
                  className="flex w-full items-center gap-1.5 rounded px-2 py-1 text-xs text-[var(--text-primary)] hover:bg-[var(--surface-hover)] transition-colors cursor-pointer"
                >
                  <FolderInput className="h-3 w-3 text-[var(--primary)]" />
                  <span>Save to folder...</span>
                </button>
              )}

              <button
                type="button"
                onClick={handleCopy}
                className="flex w-full items-center gap-1.5 rounded px-2 py-1 text-xs text-[var(--text-primary)] hover:bg-[var(--surface-hover)] transition-colors cursor-pointer"
              >
                {isCopied ? (
                  <>
                    <Check className="h-3 w-3 text-emerald-500" />
                    <span className="text-emerald-500 font-medium">Copied URL</span>
                  </>
                ) : (
                  <>
                    <Copy className="h-3 w-3 text-[var(--text-muted)]" />
                    <span>Copy URL</span>
                  </>
                )}
              </button>

              <div className="my-1 border-t border-[var(--border-subtle)]" />

              <button
                type="button"
                onClick={() => {
                  setActiveMenuTabId(null);
                  onCloseTab(tab.id);
                }}
                className="flex w-full items-center gap-1.5 rounded px-2 py-1 text-xs text-red-500 hover:bg-red-500/10 transition-colors cursor-pointer"
              >
                <X className="h-3 w-3" />
                <span>Close tab</span>
              </button>
            </div>
          )}
        </div>

        {/* Quick Close Button */}
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onCloseTab(tab.id);
          }}
          title="Close tab (Ctrl+W)"
          className="flex h-5 w-5 items-center justify-center rounded text-[var(--text-muted)] hover:text-red-500 hover:bg-red-500/10 transition-colors cursor-pointer"
        >
          <X className="h-3 w-3" />
        </button>
      </div>
    </div>
  );
}
