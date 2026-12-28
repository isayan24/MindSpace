import { Sun, Moon } from 'lucide-react';
import { useTheme } from '../hooks/useTheme';

interface ThemeToggleProps {
  className?: string;
  variant?: 'compact' | 'segmented';
}

export default function ThemeToggle({ className = '', variant = 'compact' }: ThemeToggleProps) {
  const { isDark, supportsMode, setMode } = useTheme();

  if (variant === 'segmented') {
    return (
      <div
        role="group"
        aria-label="Color mode"
        title={supportsMode ? undefined : 'Light-only theme'}
        className={`inline-flex items-center border border-[var(--border)] bg-transparent rounded-[var(--theme-radius-control)] overflow-hidden ${className}`}
      >
        <button
          type="button"
          disabled={!supportsMode}
          onClick={() => setMode('dark')}
          aria-pressed={isDark}
          className={`px-2.5 py-1 font-mono text-[10px] uppercase tracking-[0.12em] transition-colors ${
            supportsMode ? 'cursor-pointer' : 'cursor-not-allowed opacity-45'
          } ${
            isDark
              ? 'bg-[var(--text-primary)] text-[var(--background)] font-semibold'
              : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
          }`}
        >
          Dark
        </button>
        <button
          type="button"
          disabled={!supportsMode}
          onClick={() => setMode('light')}
          aria-pressed={!isDark}
          className={`px-2.5 py-1 font-mono text-[10px] uppercase tracking-[0.12em] transition-colors border-l border-[var(--border)] ${
            supportsMode ? 'cursor-pointer' : 'cursor-not-allowed opacity-75'
          } ${
            !isDark
              ? 'bg-[var(--text-primary)] text-[var(--background)] font-semibold'
              : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
          }`}
        >
          Light
        </button>
      </div>
    );
  }

  return (
    <button
      type="button"
      disabled={!supportsMode}
      onClick={() => setMode(isDark ? 'light' : 'dark')}
      aria-label={
        !supportsMode
          ? 'Light-only theme active'
          : isDark
            ? 'Switch to light theme'
            : 'Switch to dark theme'
      }
      title={
        !supportsMode
          ? 'Light-only theme'
          : isDark
            ? 'Switch to light theme'
            : 'Switch to dark theme'
      }
      className={`inline-flex h-8 w-8 items-center justify-center rounded-[var(--theme-radius-control)] border border-[var(--border)] bg-[var(--surface)] text-[var(--text-secondary)] transition-colors ${
        supportsMode
          ? 'hover:bg-[var(--surface-hover)] hover:text-[var(--text-primary)] hover:border-[var(--text-muted)] cursor-pointer'
          : 'opacity-45 cursor-not-allowed'
      } ${className}`}
    >
      {isDark ? <Sun className="h-3.5 w-3.5" /> : <Moon className="h-3.5 w-3.5" />}
    </button>
  );
}
