import { useState } from 'react';
import {
  FolderInput,
  Trash2,
  X,
  CheckSquare,
  Square,
  Copy,
  Check,
} from 'lucide-react';

export interface BatchActionDockProps {
  totalCount: number;
  selectedResourceCount: number;
  selectedFolderCount: number;
  allSelected: boolean;
  onSelectAllToggle: () => void;
  onOpenMove: () => void;
  onOpenDelete: () => void;
  onCopyUrls?: () => void;
  canCopyUrls?: boolean;
  onClearSelection: () => void;
}

export function BatchActionDock({
  totalCount,
  selectedResourceCount,
  selectedFolderCount,
  allSelected,
  onSelectAllToggle,
  onOpenMove,
  onOpenDelete,
  onCopyUrls,
  canCopyUrls = false,
  onClearSelection,
}: BatchActionDockProps) {
  const [copied, setCopied] = useState(false);

  if (totalCount === 0) return null;

  const handleCopy = () => {
    onCopyUrls?.();
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div
      role="toolbar"
      aria-label="Batch actions"
      className="reg-plate fixed bottom-6 left-1/2 -translate-x-1/2 z-40 flex w-fit max-w-[calc(100vw-2rem)] items-center gap-2 rounded-card border-[length:var(--theme-border-width,1px)] border-[var(--border)] bg-[var(--surface)] px-4 py-2 shadow-elevated animate-in fade-in slide-in-from-bottom-4 duration-200"
    >
      {/* Selection Summary Pill */}
      <div className="flex items-center gap-2 border-r border-[var(--border-subtle)] pr-3">
        <button
          type="button"
          onClick={onSelectAllToggle}
          className="flex items-center gap-1.5 rounded-control px-2 py-1 font-mono text-[10px] uppercase tracking-[0.06em] text-[var(--text-secondary)] hover:bg-[var(--surface-hover)] hover:text-[var(--text-primary)] transition-colors cursor-pointer"
          title={allSelected ? 'Deselect all visible items' : 'Select all visible items'}
        >
          {allSelected ? (
            <CheckSquare className="h-3.5 w-3.5 text-[var(--primary)]" />
          ) : (
            <Square className="h-3.5 w-3.5 text-[var(--text-muted)]" />
          )}
          <span>{allSelected ? 'All' : 'Select All'}</span>
        </button>

        <span className="font-mono text-[11px] font-semibold text-[var(--text-primary)] px-1">
          {totalCount} {totalCount === 1 ? 'item' : 'items'}
        </span>

        {(selectedFolderCount > 0 || selectedResourceCount > 0) && (
          <span className="font-mono text-[10px] text-[var(--text-muted)] hidden sm:inline">
            ({selectedFolderCount > 0 ? `${selectedFolderCount} folder${selectedFolderCount > 1 ? 's' : ''}` : ''}
            {selectedFolderCount > 0 && selectedResourceCount > 0 ? ', ' : ''}
            {selectedResourceCount > 0 ? `${selectedResourceCount} resource${selectedResourceCount > 1 ? 's' : ''}` : ''})
          </span>
        )}
      </div>

      {/* Action Buttons */}
      <div className="flex items-center gap-1.5">
        <button
          type="button"
          onClick={onOpenMove}
          className="flex items-center gap-1.5 rounded-control bg-[var(--surface-well)] px-3 py-1.5 font-mono text-[10.5px] uppercase tracking-[0.06em] font-medium text-[var(--text-primary)] hover:bg-[var(--surface-hover)] hover:border-[var(--primary)] border border-[var(--border)] transition-colors cursor-pointer"
          title="Move selected items (M)"
        >
          <FolderInput className="h-3.5 w-3.5 text-[var(--primary)]" />
          <span>Move</span>
          <kbd className="hidden md:inline">M</kbd>
        </button>

        {canCopyUrls && (
          <button
            type="button"
            onClick={handleCopy}
            className="flex items-center gap-1.5 rounded-control bg-[var(--surface-well)] px-3 py-1.5 font-mono text-[10.5px] uppercase tracking-[0.06em] font-medium text-[var(--text-primary)] hover:bg-[var(--surface-hover)] border border-[var(--border)] transition-colors cursor-pointer"
            title="Copy URLs for selected items"
          >
            {copied ? (
              <Check className="h-3.5 w-3.5 text-[var(--image)]" />
            ) : (
              <Copy className="h-3.5 w-3.5 text-[var(--text-muted)]" />
            )}
            <span>{copied ? 'Copied' : 'Copy URLs'}</span>
          </button>
        )}

        <button
          type="button"
          onClick={onOpenDelete}
          className="flex items-center gap-1.5 rounded-control bg-[#e86a5e]/10 px-3 py-1.5 font-mono text-[10.5px] uppercase tracking-[0.06em] font-medium text-[#e86a5e] hover:bg-[#e86a5e]/20 border border-[#e86a5e]/30 transition-colors cursor-pointer"
          title="Delete selected items (Del)"
        >
          <Trash2 className="h-3.5 w-3.5" />
          <span>Delete</span>
          <kbd className="hidden md:inline font-mono text-[9px] rounded bg-rose-500/15 px-1 py-0.5 text-rose-600 dark:text-rose-400 border border-rose-500/30">
            Del
          </kbd>
        </button>
      </div>

      {/* Dismiss / Deselect */}
      <div className="border-l border-[var(--border-subtle)] pl-2">
        <button
          type="button"
          onClick={onClearSelection}
          className="rounded-lg p-1.5 text-[var(--text-muted)] hover:bg-[var(--surface-hover)] hover:text-[var(--text-primary)] transition-colors cursor-pointer"
          title="Clear selection (Esc)"
        >
          <X className="h-4 w-4" />
        </button>
      </div>
    </div>
  );
}
