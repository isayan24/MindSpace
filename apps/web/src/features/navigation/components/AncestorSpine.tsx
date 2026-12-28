import { Layers, Folder, ChevronRight, ChevronsLeft } from 'lucide-react';

export interface AncestorSpineProps {
  id: string;
  name: string;
  type: 'workspace' | 'container';
  onClick: () => void;
  index: number;
  onToggleCollapse?: () => void;
}

export function AncestorSpine({
  name,
  type,
  onClick,
  index,
  onToggleCollapse,
}: AncestorSpineProps) {
  const isWorkspace = type === 'workspace';

  return (
    <div
      onClick={onClick}
      role="button"
      tabIndex={0}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          onClick();
        }
      }}
      className="ds-sidebar-rail group relative flex h-full w-9 shrink-0 flex-col items-center justify-between border-r border-[var(--border)] bg-[var(--surface)] hover:bg-[var(--surface-hover)] py-3 transition-colors cursor-pointer select-none"
    >
      {/* Top Icon */}
      <div className="flex flex-col items-center gap-1">
        <div
          className={`flex h-6 w-6 items-center justify-center rounded-md text-xs transition-colors ${
            isWorkspace
              ? 'bg-blue-500/10 text-[var(--primary)] group-hover:bg-blue-500/20'
              : 'bg-amber-500/10 text-amber-500 group-hover:bg-amber-500/20'
          }`}
        >
          {isWorkspace ? <Layers className="h-3.5 w-3.5" /> : <Folder className="h-3.5 w-3.5" />}
        </div>
      </div>

      {/* Middle Vertical Text Label */}
      <div className="flex flex-1 items-center justify-center overflow-hidden py-4">
        <span
          className="truncate text-[11px] font-semibold tracking-wide text-[var(--text-secondary)] group-hover:text-[var(--text-primary)] transition-colors [writing-mode:vertical-rl] rotate-180 max-h-[45vh]"
          title={name}
        >
          {name}
        </span>
      </div>

      {/* Bottom Step Indicator / Collapse Toggle */}
      {onToggleCollapse ? (
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onToggleCollapse();
          }}
          title="Collapse ancestor rails"
          aria-label="Collapse ancestor rails"
          className="flex h-6 w-6 items-center justify-center rounded-xs text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--surface-hover)] transition-colors cursor-pointer"
        >
          <ChevronsLeft className="h-3 w-3" />
        </button>
      ) : (
        <div className="flex h-5 w-5 items-center justify-center text-[10px] text-[var(--text-muted)] group-hover:text-[var(--text-primary)] transition-colors">
          <ChevronRight className="h-3 w-3" />
        </div>
      )}

      {/* Hover Floating Tooltip */}
      <div className="absolute left-full top-8 ml-2 z-50 hidden group-hover:flex items-center gap-1.5 rounded-lg border border-[var(--border)] bg-[var(--surface)] px-2.5 py-1 text-xs font-semibold text-[var(--text-primary)] shadow-lg whitespace-nowrap animate-in fade-in zoom-in-95 duration-100 pointer-events-none">
        <span className="text-[10px] uppercase font-bold text-[var(--text-muted)]">
          {isWorkspace ? 'Workspace' : `Level ${index + 1}`}
        </span>
        <span className="text-[var(--text-muted)]">•</span>
        <span>{name}</span>
      </div>
    </div>
  );
}
