import React from 'react';
import { AlignJustify, LayoutGrid, List } from 'lucide-react';

export type ResourceViewMode = 'headlines' | 'list' | 'cards';

interface ViewModeToggleProps {
  viewMode: ResourceViewMode;
  onChange: (mode: ResourceViewMode) => void;
  className?: string;
}

export function ViewModeToggle({
  viewMode,
  onChange,
  className = '',
}: ViewModeToggleProps) {
  const modes: { id: ResourceViewMode; label: string; icon: React.ReactNode; shortcut: string }[] = [
    { id: 'headlines', label: 'Headlines', icon: <AlignJustify className="h-3.5 w-3.5" />, shortcut: '1' },
    { id: 'list', label: 'List', icon: <List className="h-3.5 w-3.5" />, shortcut: '2' },
    { id: 'cards', label: 'Cards', icon: <LayoutGrid className="h-3.5 w-3.5" />, shortcut: '3' },
  ];

  return (
    <div
      role="group"
      aria-label="View mode toggle"
      className={`inline-flex items-center rounded-control border border-[var(--border)] bg-transparent overflow-hidden text-xs ${className}`}
    >
      {modes.map((mode, idx) => {
        const isActive = viewMode === mode.id;
        return (
          <button
            key={mode.id}
            type="button"
            onClick={() => onChange(mode.id)}
            title={`${mode.label} view (${mode.shortcut})`}
            aria-label={`${mode.label} view`}
            aria-pressed={isActive}
            className={`flex items-center justify-center px-2 py-1.5 transition-colors cursor-pointer ${
              idx > 0 ? 'border-l border-[var(--border)]' : ''
            } ${
              isActive
                ? 'bg-[var(--text-primary)] text-[var(--background)]'
                : 'text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--surface-hover)]'
            }`}
          >
            {mode.icon}
          </button>
        );
      })}
    </div>
  );
}
