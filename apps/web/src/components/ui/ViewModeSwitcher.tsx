import { FileText, LayoutGrid, List, Network } from 'lucide-react';

export type ViewMode = 'document' | 'grid' | 'list' | 'canvas';

interface ViewModeSwitcherProps {
  activeView: ViewMode;
  onViewChange: (mode: ViewMode) => void;
  className?: string;
}

export function ViewModeSwitcher({
  activeView,
  onViewChange,
  className = '',
}: ViewModeSwitcherProps) {
  const modes: { id: ViewMode; label: string; icon: React.ReactNode }[] = [
    { id: 'document', label: 'Doc', icon: <FileText className="h-3 w-3" /> },
    { id: 'grid', label: 'Grid', icon: <LayoutGrid className="h-3 w-3" /> },
    { id: 'list', label: 'List', icon: <List className="h-3 w-3" /> },
    { id: 'canvas', label: 'Canvas', icon: <Network className="h-3 w-3" /> },
  ];

  return (
    <div
      className={`inline-flex items-center rounded-[var(--theme-radius-control)] border-[length:var(--theme-border-width,1px)] border-[var(--border)] bg-transparent overflow-hidden ${className}`}
    >
      {modes.map((mode, idx) => {
        const isActive = activeView === mode.id;
        return (
          <button
            key={mode.id}
            type="button"
            onClick={() => onViewChange(mode.id)}
            className={`flex items-center gap-1.5 px-2.5 py-1 font-mono text-[10px] uppercase tracking-[0.1em] transition-colors cursor-pointer ${
              idx > 0 ? 'border-l-[length:var(--theme-border-width,1px)] border-[var(--border)]' : ''
            } ${
              isActive
                ? 'bg-[var(--text-primary)] text-[var(--background)] font-semibold'
                : 'text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--surface-hover)]'
            }`}
          >
            {mode.icon}
            <span>{mode.label}</span>
          </button>
        );
      })}
    </div>
  );
}
