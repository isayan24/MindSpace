import { useState, useRef, useEffect } from 'react';
import { Plus, ChevronDown, Image as ImageIcon, FileText, Link2, FolderPlus, UploadCloud, Sparkles } from 'lucide-react';

export interface AddResourceMenuProps {
  onUploadImage: () => void;
  onUploadFile?: () => void;
  onNewNote: () => void;
  onSaveLink: () => void;
  onNewFolder?: () => void;
  onNewWhiteboard?: () => void;
  triggerClassName?: string;
  triggerLabel?: string;
  triggerTitle?: string;
  align?: 'left' | 'right';
  showFolderOption?: boolean;
  variant?: 'primary' | 'outline' | 'ghost' | 'sidebar';
  iconOnly?: boolean;
}

export function AddResourceMenu({
  onUploadImage,
  onUploadFile,
  onNewNote,
  onSaveLink,
  onNewFolder,
  onNewWhiteboard,
  triggerClassName,
  triggerLabel = 'Add',
  triggerTitle,
  align = 'right',
  showFolderOption = true,
  variant = 'primary',
  iconOnly = false,
}: AddResourceMenuProps) {
  const [isOpen, setIsOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement | null>(null);

  // Close on outside click or Escape key
  useEffect(() => {
    if (!isOpen) return;

    function handleClickOutside(event: MouseEvent) {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setIsOpen(false);
      }
    }

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        setIsOpen(false);
      }
    }

    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen]);

  const getTriggerStyles = () => {
    if (triggerClassName) return triggerClassName;

    if (iconOnly) {
      return 'flex h-5 w-5 items-center justify-center rounded-control text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--surface-hover)] transition-colors cursor-pointer';
    }

    switch (variant) {
      case 'primary':
        return 'flex items-center gap-1.5 rounded-control border border-[var(--primary)] bg-[var(--primary)] px-3 py-1.5 font-mono text-[10.5px] uppercase tracking-[0.06em] font-semibold text-[var(--on-primary)] hover:bg-[var(--primary-hover)] hover:border-[var(--primary-hover)] transition-colors cursor-pointer';
      case 'outline':
        return 'flex items-center gap-1.5 rounded-control border border-[var(--border)] bg-transparent px-3 py-1.5 font-mono text-[10.5px] uppercase tracking-[0.06em] font-medium text-[var(--text-primary)] hover:bg-[var(--surface-hover)] hover:border-[var(--text-secondary)] transition-colors cursor-pointer';
      case 'sidebar':
        return 'flex w-full items-center justify-between rounded-control px-2.5 py-1.5 text-xs font-medium text-[var(--text-secondary)] hover:bg-[var(--surface-hover)] hover:text-[var(--text-primary)] transition-colors cursor-pointer';
      case 'ghost':
      default:
        return 'flex items-center gap-1.5 rounded-control px-2.5 py-1.5 font-mono text-[10.5px] uppercase tracking-[0.06em] font-medium text-[var(--text-secondary)] hover:bg-[var(--surface-hover)] hover:text-[var(--text-primary)] transition-colors cursor-pointer';
    }
  };

  const handleSelect = (callback: () => void) => {
    setIsOpen(false);
    callback();
  };

  return (
    <div ref={containerRef} className="relative inline-block text-left">
      <button
        type="button"
        onClick={() => setIsOpen((prev) => !prev)}
        aria-expanded={isOpen}
        aria-haspopup="true"
        title={triggerTitle || (iconOnly ? 'Add resource' : triggerLabel)}
        className={getTriggerStyles()}
      >
        {iconOnly ? (
          <Plus className="h-3 w-3" />
        ) : (
          <>
            <div className="flex items-center gap-1.5">
              <Plus className="h-3.5 w-3.5" />
              <span>{triggerLabel}</span>
            </div>
            <ChevronDown
              className={`h-3 w-3 transition-transform duration-150 ${isOpen ? 'rotate-180' : ''}`}
            />
          </>
        )}
      </button>

      {isOpen && (
        <div
          className={`absolute ${
            align === 'right' ? 'right-0' : 'left-0'
          } mt-1.5 w-52 origin-top rounded-card border border-[var(--border)] bg-[var(--surface)] shadow-elevated p-1 z-50 animate-in fade-in zoom-in-95 duration-100`}
        >
          <div className="space-y-0.5">
            <button
              type="button"
              onClick={() => handleSelect(onNewNote)}
              className="flex w-full items-center gap-2.5 rounded-control px-2.5 py-2 text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--surface-hover)] transition-colors cursor-pointer text-left"
            >
              <div className="flex h-6 w-6 shrink-0 items-center justify-center rounded-control border border-[var(--border-subtle)] bg-[var(--surface-well)] text-[var(--text-resource)]">
                <FileText className="h-3.5 w-3.5" />
              </div>
              <div className="flex flex-col">
                <span className="font-semibold">New Note</span>
                <span className="font-mono text-[9.5px] uppercase tracking-[0.06em] text-[var(--text-muted)]">TipTap rich-text</span>
              </div>
            </button>

            {onNewWhiteboard && (
              <button
                type="button"
                onClick={() => handleSelect(onNewWhiteboard)}
                className="flex w-full items-center gap-2.5 rounded-control px-2.5 py-2 text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--surface-hover)] transition-colors cursor-pointer text-left"
              >
                <div className="flex h-6 w-6 shrink-0 items-center justify-center rounded-control border border-[var(--border-subtle)] bg-[var(--surface-well)] text-[var(--primary)]">
                  <Sparkles className="h-3.5 w-3.5" />
                </div>
                <div className="flex flex-col">
                  <span className="font-semibold">Whiteboard</span>
                  <span className="font-mono text-[9.5px] uppercase tracking-[0.06em] text-[var(--text-muted)]">Excalidraw canvas</span>
                </div>
              </button>
            )}

            <button
              type="button"
              onClick={() => handleSelect(onSaveLink)}
              className="flex w-full items-center gap-2.5 rounded-control px-2.5 py-2 text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--surface-hover)] transition-colors cursor-pointer text-left"
            >
              <div className="flex h-6 w-6 shrink-0 items-center justify-center rounded-control border border-[var(--border-subtle)] bg-[var(--surface-well)] text-[var(--text-secondary)]">
                <Link2 className="h-3.5 w-3.5" />
              </div>
              <div className="flex flex-col">
                <span className="font-semibold">Save Link</span>
                <span className="font-mono text-[9.5px] uppercase tracking-[0.06em] text-[var(--text-muted)]">Web bookmark</span>
              </div>
            </button>

            <button
              type="button"
              onClick={() => handleSelect(onUploadImage)}
              className="flex w-full items-center gap-2.5 rounded-control px-2.5 py-2 text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--surface-hover)] transition-colors cursor-pointer text-left"
            >
              <div className="flex h-6 w-6 shrink-0 items-center justify-center rounded-control border border-[var(--border-subtle)] bg-[var(--surface-well)] text-[var(--image)]">
                <ImageIcon className="h-3.5 w-3.5" />
              </div>
              <div className="flex flex-col">
                <span className="font-semibold">Upload Image</span>
                <span className="font-mono text-[9.5px] uppercase tracking-[0.06em] text-[var(--text-muted)]">PNG, JPG, WebP, SVG</span>
              </div>
            </button>

            {onUploadFile && (
              <button
                type="button"
                onClick={() => handleSelect(onUploadFile)}
                className="flex w-full items-center gap-2.5 rounded-control px-2.5 py-2 text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--surface-hover)] transition-colors cursor-pointer text-left"
              >
                <div className="flex h-6 w-6 shrink-0 items-center justify-center rounded-control border border-[var(--border-subtle)] bg-[var(--surface-well)] text-[var(--pdf)]">
                  <UploadCloud className="h-3.5 w-3.5" />
                </div>
                <div className="flex flex-col">
                  <span className="font-semibold">Upload Document</span>
                  <span className="font-mono text-[9.5px] uppercase tracking-[0.06em] text-[var(--text-muted)]">PDF, Docs, Code</span>
                </div>
              </button>
            )}

            {showFolderOption && onNewFolder && (
              <>
                <div className="my-1 border-t border-[var(--border-subtle)]" />
                <button
                  type="button"
                  onClick={() => handleSelect(onNewFolder)}
                  className="flex w-full items-center gap-2.5 rounded-control px-2.5 py-2 text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--surface-hover)] transition-colors cursor-pointer text-left"
                >
                  <div className="flex h-6 w-6 shrink-0 items-center justify-center rounded-control border border-[var(--border-subtle)] bg-[var(--surface-well)] text-[var(--container)]">
                    <FolderPlus className="h-3.5 w-3.5" />
                  </div>
                  <div className="flex flex-col">
                    <span className="font-semibold">New Folder</span>
                    <span className="font-mono text-[9.5px] uppercase tracking-[0.06em] text-[var(--text-muted)]">Sub-container</span>
                  </div>
                </button>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
