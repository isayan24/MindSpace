import { useState, useRef, useEffect } from 'react';
import { useSyncStatus } from '../hooks/useSyncStatus';
import { RefreshCw, AlertCircle, Database, CloudCheck, CloudOff, CloudUpload } from 'lucide-react';

function formatRelativeTime(timestamp: number | null): string {
  if (!timestamp) return 'Never';
  const diffSec = Math.floor((Date.now() - timestamp) / 1000);
  if (diffSec < 10) return 'Just now';
  if (diffSec < 60) return `${diffSec}s ago`;
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHour = Math.floor(diffMin / 60);
  return `${diffHour}h ago`;
}

export function SyncStatusPill() {
  const {
    isDesktop,
    status,
    pendingCount,
    lastSyncAt,
    errorMessage,
    isSyncing,
    triggerSync,
  } = useSyncStatus();

  const [isOpen, setIsOpen] = useState(false);
  const popoverRef = useRef<HTMLDivElement | null>(null);

  // Close popover when clicking outside or pressing Escape
  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (popoverRef.current && !popoverRef.current.contains(event.target as Node)) {
        setIsOpen(false);
      }
    }
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        setIsOpen(false);
      }
    }

    if (isOpen) {
      document.addEventListener('mousedown', handleClickOutside);
      document.addEventListener('keydown', handleKeyDown);
    }
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen]);

  // Don't render in browser environment
  if (!isDesktop) return null;

  const statusConfig = (() => {
    if (status === 'waking') {
      return {
        title: 'Waking cloud... (click for details)',
        buttonClass: ' text-amber-500 animate-pulse',
        icon: <RefreshCw className="h-3.5 w-3.5 animate-spin" />,
      };
    }
    if (status === 'syncing') {
      return {
        title: `Syncing${pendingCount > 0 ? ` (${pendingCount})` : ''} — click for details`,
        buttonClass: ' text-amber-500',
        icon: <RefreshCw className="h-3.5 w-3.5 animate-spin" />,
      };
    }
    if (status === 'offline') {
      return {
        title: `Offline${pendingCount > 0 ? ` (${pendingCount} pending)` : ''} — click for details`,
        buttonClass: ' text-[var(--text-muted)]',
        icon: <CloudOff className="h-3.5 w-3.5" />,
      };
    }
    if (status === 'error') {
      return {
        title: 'Sync error — click for details',
        buttonClass: ' text-red-500',
        icon: <AlertCircle className="h-3.5 w-3.5" />,
      };
    }
    if (pendingCount > 0) {
      return {
        title: `Pending (${pendingCount}) — click for details`,
        buttonClass: ' text-amber-500 animate-pulse',
        icon: <CloudUpload className="h-3.5 w-3.5" />,
      };
    }
    return {
      title: 'Saved locally — click for details',
      buttonClass: ' text-emerald-500 hover:bg-emerald-500/10',
      icon: <CloudCheck className="h-3.5 w-3.5" />,
    };
  })();

  return (
    <div className="relative inline-flex items-center shrink-0" ref={popoverRef}>
      <button
        type="button"
        onClick={() => setIsOpen((prev) => !prev)}
        title={statusConfig.title}
        aria-label={statusConfig.title}
        className={`flex h-7 w-7 items-center justify-center rounded-control border border-transparent hover:border-[var(--border)] transition-colors cursor-pointer shrink-0 ${statusConfig.buttonClass}`}
      >
        {statusConfig.icon}
      </button>

      {/* Popover */}
      {isOpen && (
        <div className="reg-plate absolute left-0 top-8 z-50 w-64 rounded-card border-[length:var(--theme-border-width,1px)] border-[var(--border)] bg-[var(--surface)] p-3 shadow-elevated animate-in fade-in duration-100">
          <div className="flex items-center justify-between border-b border-[var(--border-subtle)] pb-2">
            <div className="flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-[0.1em] text-[var(--text-primary)]">
              <Database className="h-3.5 w-3.5 text-[var(--primary)]" />
              <span>SQLite Sync</span>
            </div>
            <span className="border border-[var(--border-subtle)] bg-[var(--surface-well)] px-1.5 py-0.5 font-mono text-[9.5px] uppercase tracking-[0.08em] text-[var(--text-muted)]">
              WAL
            </span>
          </div>

          <div className="mt-2.5 space-y-1.5 text-xs">
            <div className="flex items-center justify-between text-[var(--text-secondary)]">
              <span>Status</span>
              <span className="font-mono text-[11px] uppercase text-[var(--text-primary)]">
                {status}
              </span>
            </div>

            <div className="flex items-center justify-between text-[var(--text-secondary)]">
              <span>Pending changes</span>
              <span className="font-mono text-[11px] text-[var(--text-primary)]">
                {pendingCount}
              </span>
            </div>

            <div className="flex items-center justify-between text-[var(--text-secondary)]">
              <span>Last synced</span>
              <span className="font-mono text-[11px] text-[var(--text-primary)]">
                {formatRelativeTime(lastSyncAt)}
              </span>
            </div>

            {status === 'waking' && (
              <div className="mt-2 border border-[var(--primary-border)] bg-[var(--primary-soft)] p-2 text-[11px] text-[var(--primary)] leading-tight">
                Reconnecting to cloud... Free-tier backend is spinning up (20-30s).
              </div>
            )}

            {errorMessage && (
              <div className="mt-2 border border-[#e86a5e]/35 bg-[#e86a5e]/10 p-2 text-[11px] text-[#e86a5e] leading-tight">
                {errorMessage}
              </div>
            )}
          </div>

          <div className="mt-3 border-t border-[var(--border-subtle)] pt-2.5">
            <button
              type="button"
              disabled={isSyncing}
              onClick={() => triggerSync()}
              className="btn-editorial w-full py-1.5"
            >
              <RefreshCw
                className={`h-3.5 w-3.5 ${isSyncing ? 'animate-spin' : ''}`}
              />
              <span>{status === 'waking' ? 'Waking cloud...' : isSyncing ? 'Syncing...' : 'Sync Now'}</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
