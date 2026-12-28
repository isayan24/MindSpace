import { RotateCcw } from 'lucide-react';
import {
  FOLDER_COLOR_IDS,
  FOLDER_ICON_IDS,
  type FolderColorId,
  type FolderIconId,
} from '@mindspace/shared';
import { FOLDER_COLOR_STYLES, FOLDER_ICON_MAP } from './ContainerIcon';

interface FolderAppearancePickerProps {
  icon?: FolderIconId | string | null;
  color?: FolderColorId | string | null;
  onChange: (next: { icon?: FolderIconId | null; color?: FolderColorId | null }) => void;
  disabled?: boolean;
  className?: string;
}

export function FolderAppearancePicker({
  icon,
  color,
  onChange,
  disabled = false,
  className = '',
}: FolderAppearancePickerProps) {
  const activeIcon: FolderIconId =
    icon && (FOLDER_ICON_IDS as readonly string[]).includes(icon)
      ? (icon as FolderIconId)
      : 'folder';
  const activeColor: FolderColorId =
    color && (FOLDER_COLOR_IDS as readonly string[]).includes(color)
      ? (color as FolderColorId)
      : 'default';

  const isCustomized = activeIcon !== 'folder' || activeColor !== 'default';

  return (
    <div
      className={`w-64 rounded-card border border-[var(--border)] bg-[var(--surface)] p-3 shadow-elevated space-y-3 ${className}`}
      onClick={(e) => e.stopPropagation()}
    >
      <div className="flex items-center justify-between">
        <span className="font-mono text-[10px] uppercase tracking-[0.12em] text-[var(--text-muted)]">
          Color
        </span>
        {isCustomized && (
          <button
            type="button"
            disabled={disabled}
            onClick={() => onChange({ icon: null, color: null })}
            className="inline-flex items-center gap-1 font-mono text-[9.5px] uppercase tracking-[0.08em] text-[var(--text-muted)] hover:text-[var(--text-primary)] transition-colors cursor-pointer disabled:opacity-50"
          >
            <RotateCcw className="h-2.5 w-2.5" />
            <span>Reset</span>
          </button>
        )}
      </div>

      <div className="grid grid-cols-8 gap-1.5">
        {FOLDER_COLOR_IDS.map((colorId) => {
          const style = FOLDER_COLOR_STYLES[colorId];
          const isSelected = activeColor === colorId;
          return (
            <button
              key={colorId}
              type="button"
              disabled={disabled}
              title={style.label}
              aria-label={`Color ${style.label}`}
              aria-pressed={isSelected}
              onClick={() => onChange({ color: colorId === 'default' ? null : colorId })}
              className={`flex h-6 w-6 items-center justify-center rounded-full border transition-transform cursor-pointer disabled:opacity-50 ${
                isSelected
                  ? 'scale-110 border-[var(--text-primary)] ring-2 ring-[var(--primary)] ring-offset-1 ring-offset-[var(--surface)]'
                  : 'border-[var(--border)] hover:scale-105'
              }`}
              style={{ backgroundColor: style.swatch }}
            />
          );
        })}
      </div>

      <div className="border-t border-[var(--border-subtle)] pt-2.5 space-y-2">
        <span className="block font-mono text-[10px] uppercase tracking-[0.12em] text-[var(--text-muted)]">
          Icon
        </span>
        <div className="grid grid-cols-8 gap-1">
          {FOLDER_ICON_IDS.map((iconId) => {
            const IconComponent = FOLDER_ICON_MAP[iconId];
            const isSelected = activeIcon === iconId;
            return (
              <button
                key={iconId}
                type="button"
                disabled={disabled}
                title={iconId}
                aria-label={`Icon ${iconId}`}
                aria-pressed={isSelected}
                onClick={() => onChange({ icon: iconId === 'folder' ? null : iconId })}
                className={`flex h-7 w-7 items-center justify-center rounded-control border transition-colors cursor-pointer disabled:opacity-50 ${
                  isSelected
                    ? 'border-[var(--primary)] bg-[var(--primary-soft)] text-[var(--primary)]'
                    : 'border-transparent text-[var(--text-secondary)] hover:border-[var(--border)] hover:bg-[var(--surface-hover)] hover:text-[var(--text-primary)]'
                }`}
              >
                <IconComponent className="h-3.5 w-3.5" />
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
