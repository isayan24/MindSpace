import { useState, useEffect } from 'react';
import { MindSpaceLogo } from './MindSpaceLogo';
import {
  ChevronDown,
  FolderPlus,
  RefreshCw,
  Database,
  Code2,
  RotateCcw,
  ZoomIn,
  ZoomOut,
  Maximize2,
  Sun,
  Moon,
  Keyboard,
  Sparkles,
  FileText,
  Link2,
  Palette,
  Settings,
} from 'lucide-react';
import {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuLabel,
  DropdownMenuShortcut,
  DropdownMenuGroup,
} from '../ui/dropdown-menu';
import { Dialog } from '../ui/Dialog';
import { useTheme } from '../../hooks/useTheme';

interface AppBrandMenuProps {
  onCreateWorkspace?: () => void;
  onOpenSaveText?: () => void;
  onOpenSaveUrl?: () => void;
  onOpenSettings?: (tab?: 'profile' | 'appearance') => void;
}

export function AppBrandMenu({
  onCreateWorkspace,
  onOpenSaveText,
  onOpenSaveUrl,
  onOpenSettings,
}: AppBrandMenuProps) {
  const [isShortcutsOpen, setIsShortcutsOpen] = useState(false);
  const [isAboutOpen, setIsAboutOpen] = useState(false);
  const [isDbStatusOpen, setIsDbStatusOpen] = useState(false);
  const [dbStatus, setDbStatus] = useState<{
    isOpen: boolean;
    path: string;
    walMode: boolean;
    pendingOutbox: number;
  } | null>(null);

  const [isSyncing, setIsSyncing] = useState(false);
  const [appInfo, setAppInfo] = useState<{ version: string; platform: string; arch?: string } | null>(null);

  // Check if running inside Electron desktop shell
  const isDesktop = typeof window !== 'undefined' && Boolean(window.mindSpaceDesktop?.isDesktop);

  useEffect(() => {
    if (!isDesktop) return;

    // Load app version/metadata
    if (window.mindSpaceDesktop?.getAppInfo) {
      window.mindSpaceDesktop.getAppInfo().then(setAppInfo).catch(console.error);
    } else {
      setAppInfo({
        version: window.mindSpaceDesktop?.appVersion || '0.0.1',
        platform: window.mindSpaceDesktop?.platform || 'linux',
      });
    }

    // Subscribe to sync state
    if (window.mindSpaceDesktop?.sync?.onStateChange) {
      const unsubscribe = window.mindSpaceDesktop.sync.onStateChange((state) => {
        setIsSyncing(state.status === 'syncing');
      });
      return () => unsubscribe();
    }
  }, [isDesktop]);

  // Sync Trigger
  const handleTriggerSync = async () => {
    if (!window.mindSpaceDesktop?.sync?.trigger) return;
    try {
      setIsSyncing(true);
      await window.mindSpaceDesktop.sync.trigger();
    } catch (err) {
      console.error('Manual sync error:', err);
    } finally {
      setIsSyncing(false);
    }
  };

  // Inspect Local SQLite Database
  const handleInspectDb = async () => {
    if (!window.mindSpaceDesktop?.db?.status) return;
    try {
      const status = await window.mindSpaceDesktop.db.status();
      setDbStatus(status);
      setIsDbStatusOpen(true);
    } catch (err) {
      console.error('Failed to get database status:', err);
    }
  };

  // Toggle DevTools
  const handleToggleDevTools = () => {
    if (window.mindSpaceDesktop?.toggleDevTools) {
      window.mindSpaceDesktop.toggleDevTools().catch(console.error);
    }
  };

  // Reload Window
  const handleReload = () => {
    if (window.mindSpaceDesktop?.reload) {
      window.mindSpaceDesktop.reload().catch(console.error);
    } else {
      window.location.reload();
    }
  };

  // Zoom control
  const handleZoom = (action: 'in' | 'out' | 'reset') => {
    if (window.mindSpaceDesktop?.setZoom) {
      window.mindSpaceDesktop.setZoom(action).catch(console.error);
    }
  };

  const { isDark, setMode } = useTheme();

  // Theme Toggle
  const handleToggleTheme = () => {
    setMode(isDark ? 'light' : 'dark');
  };

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <button
            type="button"
            className="flex items-center gap-2 rounded-control px-1.5 py-1 text-left hover:bg-[var(--surface-hover)] transition-colors cursor-pointer outline-none focus-visible:ring-1 focus-visible:ring-[var(--primary)] group select-none"
            title="MindSpace Menu"
          >
            <MindSpaceLogo size={24} className="shrink-0" />
            <div className="flex items-center gap-1.5">
              <span className="font-serif text-[17px] leading-none tracking-[-0.01em] text-[var(--text-primary)]">
                MindSpace
              </span>
              <ChevronDown className="h-3.5 w-3.5 text-[var(--text-muted)] group-hover:text-[var(--text-primary)] transition-transform group-data-[state=open]:rotate-180" />
            </div>
          </button>
        </DropdownMenuTrigger>

        <DropdownMenuContent align="start" sideOffset={6} className="w-64">
          {/* Header Metadata */}
          <div className="px-2.5 py-2">
            <p className="font-serif text-base leading-none text-[var(--text-primary)]">MindSpace</p>
            <p className="mt-1 font-mono text-[9.5px] uppercase tracking-[0.12em] text-[var(--text-muted)]">
              {isDesktop
                ? `Desktop · v${appInfo?.version || '0.0.1'} (${appInfo?.platform || 'linux'})`
                : 'Web · Private MindSpace'}
            </p>
          </div>

          <DropdownMenuSeparator />

          {/* Knowledge Actions */}
          <DropdownMenuGroup>
            <DropdownMenuItem onClick={onCreateWorkspace}>
              <FolderPlus className="h-4 w-4 text-[var(--primary)]" />
              <span>New Workspace...</span>
              <DropdownMenuShortcut>Ctrl+N</DropdownMenuShortcut>
            </DropdownMenuItem>

            {onOpenSaveText && (
              <DropdownMenuItem onClick={onOpenSaveText}>
                <FileText className="h-4 w-4 text-[var(--text-resource)]" />
                <span>Save Note...</span>
                <DropdownMenuShortcut>Ctrl+⇧+N</DropdownMenuShortcut>
              </DropdownMenuItem>
            )}

            {onOpenSaveUrl && (
              <DropdownMenuItem onClick={onOpenSaveUrl}>
                <Link2 className="h-4 w-4 text-[var(--text-secondary)]" />
                <span>Save Link...</span>
                <DropdownMenuShortcut>Ctrl+⇧+U</DropdownMenuShortcut>
              </DropdownMenuItem>
            )}
          </DropdownMenuGroup>

          {/* Desktop Synchronization & Database */}
          {isDesktop && (
            <>
              <DropdownMenuSeparator />
              <DropdownMenuLabel>Offline & Sync</DropdownMenuLabel>
              <DropdownMenuGroup>
                <DropdownMenuItem onClick={handleTriggerSync} disabled={isSyncing}>
                  <RefreshCw className={`h-4 w-4 text-[var(--primary)] ${isSyncing ? 'animate-spin' : ''}`} />
                  <span>{isSyncing ? 'Syncing Now...' : 'Force Sync Now'}</span>
                  <DropdownMenuShortcut>Auto</DropdownMenuShortcut>
                </DropdownMenuItem>

                <DropdownMenuItem onClick={handleInspectDb}>
                  <Database className="h-4 w-4 text-[var(--text-secondary)]" />
                  <span>SQLite Database Status...</span>
                </DropdownMenuItem>
              </DropdownMenuGroup>
            </>
          )}

          <DropdownMenuSeparator />

          {/* View & Developer Tools */}
          <DropdownMenuLabel>View & Tools</DropdownMenuLabel>
          <DropdownMenuGroup>
             
            <DropdownMenuItem onClick={handleReload}>
              <RotateCcw className="h-4 w-4 text-[var(--text-muted)]" />
              <span>Reload Application</span>
              <DropdownMenuShortcut>Ctrl+R</DropdownMenuShortcut>
            </DropdownMenuItem>

            {isDesktop && (
              <>
                <DropdownMenuItem onClick={() => handleZoom('in')}>
                  <ZoomIn className="h-4 w-4 text-[var(--text-muted)]" />
                  <span>Zoom In</span>
                  <DropdownMenuShortcut>Ctrl +</DropdownMenuShortcut>
                </DropdownMenuItem>
                <DropdownMenuItem onClick={() => handleZoom('out')}>
                  <ZoomOut className="h-4 w-4 text-[var(--text-muted)]" />
                  <span>Zoom Out</span>
                  <DropdownMenuShortcut>Ctrl -</DropdownMenuShortcut>
                </DropdownMenuItem>
                <DropdownMenuItem onClick={() => handleZoom('reset')}>
                  <Maximize2 className="h-4 w-4 text-[var(--text-muted)]" />
                  <span>Reset Zoom</span>
                  <DropdownMenuShortcut>Ctrl 0</DropdownMenuShortcut>
                </DropdownMenuItem>
                <DropdownMenuItem onClick={handleToggleDevTools}>
                  <Code2 className="h-4 w-4 text-[var(--text-muted)]" />
                  <span>Developer Tools</span>
                  <DropdownMenuShortcut>F12</DropdownMenuShortcut>
                </DropdownMenuItem>
              </>
            )}
          </DropdownMenuGroup>

          <DropdownMenuSeparator />

          {/* Preferences & Help */}
          <DropdownMenuGroup>
            {onOpenSettings && (
              <>
                <DropdownMenuItem onClick={() => onOpenSettings('profile')}>
                  <Settings className="h-4 w-4 text-[var(--primary)]" />
                  <span>Settings &amp; Profile...</span>
                  <DropdownMenuShortcut>⌘,</DropdownMenuShortcut>
                </DropdownMenuItem>
                <DropdownMenuItem onClick={() => onOpenSettings('appearance')}>
                  <Palette className="h-4 w-4 text-[var(--primary)]" />
                  <span>Appearance &amp; Theme...</span>
                  <DropdownMenuShortcut>⌘⇧T</DropdownMenuShortcut>
                </DropdownMenuItem>
              </>
            )}

            <DropdownMenuItem onClick={handleToggleTheme}>
              <Sun className="h-4 w-4 text-[var(--primary)] dark:hidden" />
              <Moon className="h-4 w-4 text-[var(--primary)] hidden dark:block" />
              <span>Toggle Dark / Light Mode</span>
            </DropdownMenuItem>

            <DropdownMenuItem onClick={() => setIsShortcutsOpen(true)}>
              <Keyboard className="h-4 w-4 text-[var(--text-muted)]" />
              <span>Keyboard Shortcuts</span>
              <DropdownMenuShortcut>?</DropdownMenuShortcut>
            </DropdownMenuItem>

            <DropdownMenuItem onClick={() => setIsAboutOpen(true)}>
              <Sparkles className="h-4 w-4 text-[var(--primary)]" />
              <span>About MindSpace...</span>
            </DropdownMenuItem>
          </DropdownMenuGroup>
        </DropdownMenuContent>
      </DropdownMenu>

      {/* Keyboard Shortcuts Modal */}
      <Dialog isOpen={isShortcutsOpen} onClose={() => setIsShortcutsOpen(false)} maxWidth="md">
        <div className="flex items-center justify-between pb-3 border-b border-[var(--border-subtle)]">
          <div className="flex items-center gap-2">
            <Keyboard className="h-4 w-4 text-[var(--primary)]" />
            <h2 className="font-serif text-xl font-normal text-[var(--text-primary)]">Keyboard Shortcuts</h2>
          </div>
        </div>

        <div className="mt-4 space-y-4 text-xs">
          <div>
            <h3 className="font-mono text-[10px] font-medium text-[var(--text-muted)] uppercase tracking-[0.14em] mb-2">
              Knowledge & Workspaces
            </h3>
            <div className="space-y-1.5">
              <ShortcutRow label="Quick Search & Command Palette" shortcut="⌘K / Ctrl+K" />
              <ShortcutRow label="New Workspace" shortcut="Ctrl+N" />
              <ShortcutRow label="Quick Save Note" shortcut="Ctrl+Shift+N" />
              <ShortcutRow label="Quick Save URL" shortcut="Ctrl+Shift+U" />
              <ShortcutRow label="Toggle Sidebar" shortcut="Ctrl+B" />
              <ShortcutRow label="Open Settings" shortcut="Ctrl+," />
              <ShortcutRow label="Appearance Settings" shortcut="Ctrl+Shift+T" />
            </div>
          </div>

          <div>
            <h3 className="font-mono text-[10px] font-medium text-[var(--text-muted)] uppercase tracking-[0.14em] mb-2">
              Navigation & Tabs
            </h3>
            <div className="space-y-1.5">
              <ShortcutRow label="New Browser Research Tab" shortcut="Ctrl+T" />
              <ShortcutRow label="Close Current Tab" shortcut="Ctrl+W" />
              <ShortcutRow label="Focus Omnibox URL" shortcut="Ctrl+L" />
            </div>
          </div>

          {isDesktop && (
            <div>
              <h3 className="font-mono text-[10px] font-medium text-[var(--text-muted)] uppercase tracking-[0.14em] mb-2">
                Desktop Controls
              </h3>
              <div className="space-y-1.5">
                <ShortcutRow label="Reload Window" shortcut="Ctrl+R" />
                <ShortcutRow label="Zoom In / Zoom Out" shortcut="Ctrl + / Ctrl -" />
                <ShortcutRow label="Reset Zoom" shortcut="Ctrl 0" />
              </div>
            </div>
          )}
        </div>

        <div className="mt-6 flex justify-end">
          <button
            type="button"
            onClick={() => setIsShortcutsOpen(false)}
            className="btn-editorial-ghost"
          >
            Done
          </button>
        </div>
      </Dialog>

      {/* Database Status Modal */}
      {isDesktop && (
        <Dialog isOpen={isDbStatusOpen} onClose={() => setIsDbStatusOpen(false)} maxWidth="sm">
          <div className="flex items-center justify-between pb-3 border-b border-[var(--border-subtle)]">
            <div className="flex items-center gap-2">
              <Database className="h-4 w-4 text-[var(--primary)]" />
              <h2 className="font-serif text-xl font-normal text-[var(--text-primary)]">Local SQLite Database</h2>
            </div>
          </div>

          <div className="mt-4 space-y-3 text-xs">
            <div className="rounded-card border border-[var(--border)] bg-[var(--surface-well)] p-3 space-y-2">
              <div className="flex justify-between">
                <span className="text-[var(--text-muted)]">Engine Status:</span>
                <span className="font-mono text-[11px] uppercase tracking-[0.06em] text-[#6cc08a] flex items-center gap-1.5">
                  <span className="h-1.5 w-1.5 rounded-full bg-[#6cc08a] animate-pulse" />
                  {dbStatus?.isOpen ? 'Connected' : 'Closed'}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-[var(--text-muted)]">Journal Mode:</span>
                <span className="font-mono text-[var(--text-primary)]">
                  {dbStatus?.walMode ? 'WAL (Write-Ahead)' : 'Standard'}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-[var(--text-muted)]">Pending Outbox:</span>
                <span className="font-mono font-semibold text-[var(--primary)]">
                  {dbStatus?.pendingOutbox ?? 0} items
                </span>
              </div>
              <div className="pt-1 border-t border-[var(--border-subtle)]">
                <span className="font-mono text-[10px] text-[var(--text-muted)] block truncate" title={dbStatus?.path}>
                  PATH: {dbStatus?.path}
                </span>
              </div>
            </div>
          </div>

          <div className="mt-5 flex justify-end">
            <button
              type="button"
              onClick={() => setIsDbStatusOpen(false)}
              className="btn-editorial"
            >
              Close
            </button>
          </div>
        </Dialog>
      )}

      {/* About MindSpace Modal */}
      <Dialog isOpen={isAboutOpen} onClose={() => setIsAboutOpen(false)} maxWidth="sm">
        <div className="text-center py-2">
          <MindSpaceLogo size={48} className="mx-auto mb-3" />
          <h2 className="font-serif text-2xl font-normal text-[var(--text-primary)]">MindSpace</h2>
          <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-[var(--text-muted)] mt-1">
            Private Memory Repository
          </p>
        </div>

        <div className="mt-4 rounded-card border border-[var(--border)] bg-[var(--surface-well)] p-3 text-xs space-y-1.5">
          <div className="flex justify-between">
            <span className="text-[var(--text-muted)]">Version:</span>
            <span className="font-mono font-medium text-[var(--text-primary)]">
              {appInfo?.version || '1.0.1'}
            </span>
          </div>
          <div className="flex justify-between">
            <span className="text-[var(--text-muted)]">Platform:</span>
            <span className="font-mono text-[var(--text-primary)]">
              {isDesktop ? `${appInfo?.platform || 'linux'} (${appInfo?.arch || 'x64'})` : 'Web Browser'}
            </span>
          </div> 
        </div>

        <p className="mt-4 text-[11px] text-center text-[var(--text-muted)]">
          Built for deep knowledge management, distraction-free research, and seamless multiplatform sync.
        </p>

        <div className="mt-6 flex justify-center">
          <button
            type="button"
            onClick={() => setIsAboutOpen(false)}
            className="btn-editorial-ghost"
          >
            Close
          </button>
        </div>
      </Dialog>
    </>
  );
}

function ShortcutRow({ label, shortcut }: { label: string; shortcut: string }) {
  return (
    <div className="flex items-center justify-between py-1">
      <span className="text-[var(--text-secondary)]">{label}</span>
      <kbd className="rounded border border-[var(--border)] bg-[var(--surface-subtle)] px-2 py-0.5 font-mono text-[10px] text-[var(--text-primary)]">
        {shortcut}
      </kbd>
    </div>
  );
}
