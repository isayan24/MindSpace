import { useState, useEffect } from 'react';
import { Link, useNavigate, useLocation } from '@tanstack/react-router';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useSession } from '../../lib/auth-client';
import ThemeToggle from '../ThemeToggle';
import {
  api,
  checkAndHydrate,
  type WorkspaceItem,
  type ResourceItem,
} from '../../lib/api';
import {
  CreateWorkspaceDialog,
  RenameWorkspaceDialog,
  DeleteWorkspaceDialog,
  SidebarWorkspaceItem,
} from '../../features/workspaces';
import {
  ExplorerModalProvider,
  useOptimisticMove,
  decodeBatchDragData,
} from '../../features/explorer';
import { LogoutModal } from './LogoutModal';
import { AppBrandMenu } from './AppBrandMenu';
import { MindSpaceLogo } from './MindSpaceLogo';
import { AppLoadingScreen } from './AppLoadingScreen';
import {
  Search,
  Home,
  Layers,
  Plus,
  LogOut,
  Menu,
  X,
  PanelLeftClose,
  PanelLeftOpen,
  Palette,
} from 'lucide-react';
import { QuickCaptureProvider } from '../../features/quick-capture';
import { SyncStatusPill } from '../../features/sync';
import { UploadManagerDrawer } from '../../features/resources';
import { ToastContainer } from '../ui/toast/ToastContainer';
import { useThemeCloudSync } from '../../hooks/useTheme';
import { useSidebarStore, toggleSidebar, setSidebarCollapsed } from '../../features/navigation';
import { ScratchpadSplitDock, useScratchpadDock } from '../../features/scratchpad';

const EMPTY_WORKSPACES: WorkspaceItem[] = Object.freeze([]) as unknown as WorkspaceItem[];
const EMPTY_RESOURCES: ResourceItem[] = Object.freeze([]) as unknown as ResourceItem[];

interface AppShellProps {
  children: React.ReactNode;
  currentWorkspaceId?: string;
  currentFolderId?: string | null;
  customSidebar?: React.ReactNode;
  onSelectResource?: (resource: ResourceItem) => void;
  activeResourceId?: string | null;
}

export function AppShell({
  children,
  currentWorkspaceId,
  currentFolderId,
  customSidebar,
  onSelectResource,
  activeResourceId,
}: AppShellProps) {
  const { data: session, isPending } = useSession();
  const navigate = useNavigate();
  const location = useLocation();

  // Dialog states
  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [editingWorkspace, setEditingWorkspace] = useState<WorkspaceItem | null>(null);
  const [deletingWorkspace, setDeletingWorkspace] = useState<WorkspaceItem | null>(null);
  const [isLogoutModalOpen, setIsLogoutModalOpen] = useState(false);

  useThemeCloudSync(Boolean(session?.user));

  // Reactive Sidebar collapse state
  const isSidebarCollapsed = useSidebarStore();
  const { isOpen: isDockOpen, isExpanded: isDockExpanded } = useScratchpadDock();

  // Auto-collapse sidebar on narrow viewports (< 1024px) when Whiteboard split-dock is active
  useEffect(() => {
    if (isDockOpen && typeof window !== 'undefined' && window.innerWidth < 1024 && !isSidebarCollapsed) {
      setSidebarCollapsed(true);
    }
  }, [isDockOpen, isSidebarCollapsed]);

  // 1. Electron IPC shortcut bridge to window CustomEvents
  useEffect(() => {
    if (typeof window !== 'undefined' && window.mindSpaceDesktop?.onShortcut) {
      return window.mindSpaceDesktop.onShortcut((shortcut) => {
        window.dispatchEvent(new CustomEvent(`mindspace:${shortcut}`));
      });
    }
  }, []);

  // 2. CustomEvent listeners for app-shell level actions
  useEffect(() => {
    const handleToggleSidebar = () => toggleSidebar();
    const handleNewWorkspace = () => setIsCreateOpen(true);
    const handleOpenAppearance = () =>
      navigate({ to: '/settings', search: { tab: 'appearance' } });
    const handleOpenSettings = () =>
      navigate({ to: '/settings', search: { tab: 'profile' } });

    window.addEventListener('mindspace:toggle-sidebar', handleToggleSidebar);
    window.addEventListener('mindspace:new-workspace', handleNewWorkspace);
    window.addEventListener('mindspace:toggle-theme-customizer', handleOpenAppearance);
    window.addEventListener('mindspace:open-settings', handleOpenSettings);
    return () => {
      window.removeEventListener('mindspace:toggle-sidebar', handleToggleSidebar);
      window.removeEventListener('mindspace:new-workspace', handleNewWorkspace);
      window.removeEventListener('mindspace:toggle-theme-customizer', handleOpenAppearance);
      window.removeEventListener('mindspace:open-settings', handleOpenSettings);
    };
  }, [navigate]);

  // 3. Fallback DOM keydown listeners (Web browser & standard focus)
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      const isMod = e.ctrlKey || e.metaKey;
      if (!isMod) return;

      const key = e.key.toLowerCase();
      const target = e.target as HTMLElement | null;
      const isInput =
        target?.tagName === 'INPUT' ||
        target?.tagName === 'TEXTAREA' ||
        target?.tagName === 'SELECT' ||
        Boolean(target?.isContentEditable) ||
        Boolean(target?.closest('[contenteditable="true"]')) ||
        Boolean(target?.closest('.ProseMirror'));

      // Sidebar Toggle: Ctrl+B / Cmd+B
      if (!e.shiftKey && key === 'b') {
        e.preventDefault();
        toggleSidebar();
        return;
      }

      // Settings: Ctrl+, / Cmd+,
      if (!e.shiftKey && key === ',') {
        e.preventDefault();
        navigate({ to: '/settings', search: { tab: 'profile' } });
        return;
      }

      // Appearance Settings: Ctrl+Shift+T / Cmd+Shift+T
      if (e.shiftKey && key === 't') {
        e.preventDefault();
        navigate({ to: '/settings', search: { tab: 'appearance' } });
        return;
      }

      // Quick Save Note: Ctrl+Shift+N / Cmd+Shift+N
      if (e.shiftKey && key === 'n') {
        e.preventDefault();
        window.dispatchEvent(new CustomEvent('mindspace:quick-save-note'));
        return;
      }

      // Quick Save URL: Ctrl+Shift+U / Cmd+Shift+U
      if (e.shiftKey && key === 'u') {
        e.preventDefault();
        window.dispatchEvent(new CustomEvent('mindspace:quick-save-url'));
        return;
      }

      // New Workspace: Ctrl+N / Cmd+N (without Shift)
      if (!e.shiftKey && key === 'n' && !isInput) {
        e.preventDefault();
        setIsCreateOpen(true);
        return;
      }

      // Navigation & Tabs fallback
      if (!e.shiftKey && key === 't' && !isInput) {
        e.preventDefault();
        window.dispatchEvent(new CustomEvent('mindspace:new-tab'));
        return;
      }

      if (!e.shiftKey && key === 'w' && !isInput) {
        e.preventDefault();
        window.dispatchEvent(new CustomEvent('mindspace:close-tab'));
        return;
      }

      if (!e.shiftKey && key === 'l' && !isInput) {
        // Only intercept Ctrl+L/Cmd+L when running inside MindSpace Desktop with an embedded browser
        if (typeof window !== 'undefined' && window.mindSpaceDesktop?.browser) {
          e.preventDefault();
          window.dispatchEvent(new CustomEvent('mindspace:focus-omnibox'));
        }
        return;
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [navigate]);

  // Forward intercepted external link clicks from Electron main window to active view tabs
  useEffect(() => {
    if (typeof window === 'undefined' || !window.mindSpaceDesktop?.browser?.onOpenUrlInTab) return;
    return window.mindSpaceDesktop.browser.onOpenUrlInTab((url) => {
      window.dispatchEvent(new CustomEvent('mindspace:open-url-in-tab', { detail: { url } }));
    });
  }, []);

  // Workspace action menu state (outside-click handling lives inside SidebarWorkspaceItem)
  const [activeMenuWorkspaceId, setActiveMenuWorkspaceId] = useState<string | null>(null);

  // Mobile sidebar open state
  const [isMobileSidebarOpen, setIsMobileSidebarOpen] = useState(false);
  const [dragOverWorkspaceId, setDragOverWorkspaceId] = useState<string | null>(null);

  const queryClient = useQueryClient();
  const isDesktop = typeof window !== 'undefined' && Boolean(window.mindSpaceDesktop?.db);
  const [desktopDbUserId, setDesktopDbUserId] = useState<string | null>(null);
  const isDesktopDbReady = !isDesktop || (Boolean(session?.user?.id) && desktopDbUserId === session?.user?.id);

  // Query workspaces
  const { data: workspaces = EMPTY_WORKSPACES, isLoading: isLoadingWorkspaces } = useQuery({
    queryKey: ['workspaces'],
    queryFn: () => api.workspaces.list(),
    enabled: !!session?.user && isDesktopDbReady,
  });

  // Query unorganized resources for badge count
  const { data: unorganizedResources = EMPTY_RESOURCES } = useQuery({
    queryKey: ['resources', 'unorganized'],
    queryFn: () => api.resources.list({ workspaceId: null }),
    enabled: !!session?.user && isDesktopDbReady,
  });
  const unorganizedCount = unorganizedResources.length;

  const { moveOptimistic } = useOptimisticMove();

  const handleDropOnWorkspace = (e: React.DragEvent, workspaceId: string) => {
    e.preventDefault();
    setDragOverWorkspaceId(null);
    const batch = decodeBatchDragData(e);
    if (batch && (batch.resourceIds.length > 0 || batch.folderIds.length > 0)) {
      const ws = workspaces.find((w) => w.id === workspaceId);
      moveOptimistic({
        resourceIds: batch.resourceIds,
        folderIds: batch.folderIds,
        target: {
          workspaceId,
          parentNodeId: null,
        },
        destinationName: ws?.name || 'Workspace',
      });
    }
  };

  // Background hydration and desktop database binding
  useEffect(() => {
    const userId = session?.user?.id;
    if (!userId) {
      setDesktopDbUserId(null);
      return;
    }

    let cancelled = false;

    async function bindAndHydrate(activeUserId: string) {
      if (isDesktop && window.mindSpaceDesktop?.auth?.switchUser) {
        try {
          await window.mindSpaceDesktop.auth.switchUser(activeUserId);
        } catch (err) {
          console.error('[AppShell] Failed to switch desktop database user:', err);
          return;
        }
        if (cancelled) return;
        setDesktopDbUserId(activeUserId);
        queryClient.invalidateQueries();
      }

      const result = await checkAndHydrate(activeUserId);
      if (!cancelled && result.hydrated) {
        queryClient.invalidateQueries();
      }
    }

    bindAndHydrate(userId).catch(console.error);

    return () => {
      cancelled = true;
    };
  }, [session?.user?.id, isDesktop, queryClient]);

  // Invalidate active queries when background sync completes
  useEffect(() => {
    if (!window.mindSpaceDesktop?.sync) return;
    const unsubscribe = window.mindSpaceDesktop.sync.onSyncEvent((event) => {
      if (event.type === 'synced') {
        queryClient.invalidateQueries({ queryKey: ['workspaces'] });
        queryClient.invalidateQueries({ queryKey: ['workspace'] });
        queryClient.invalidateQueries({ queryKey: ['nodes'] });
        queryClient.invalidateQueries({ queryKey: ['node'] });
        queryClient.invalidateQueries({ queryKey: ['resources'] });
        queryClient.invalidateQueries({ queryKey: ['scratchpad'] });
      }
    });
    return () => {
      unsubscribe();
    };
  }, [queryClient]);

  // Close workspace context menu on Escape
  useEffect(() => {
    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') {
        setActiveMenuWorkspaceId(null);
      }
    }
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, []);

  if (isPending) {
    return <AppLoadingScreen />;
  }

  if (!session?.user) {
    return <>{children}</>;
  }

  const user = session.user;
  const userInitial = user.name ? user.name.charAt(0).toUpperCase() : 'U';

  const defaultSidebarContent = (
    <aside className="ds-sidebar flex h-full w-56 shrink-0 flex-col border-r border-[var(--border)] bg-[var(--surface)] select-none text-xs">
      {/* 1. Header with App Brand Menu & Collapse Button */}
      <div className="flex h-12 items-center justify-between px-2.5 border-b border-[var(--border-subtle)]">
        <AppBrandMenu
          onCreateWorkspace={() => setIsCreateOpen(true)}
          onOpenSettings={(tab) => navigate({ to: '/settings', search: { tab: tab || 'profile' } })}
        />
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={toggleSidebar}
            title="Collapse sidebar (Ctrl+B)"
            className="flex h-6 w-6 items-center justify-center rounded-xs text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--surface-hover)] transition-colors cursor-pointer"
          >
            <PanelLeftClose className="h-3.5 w-3.5" />
          </button>
          {isMobileSidebarOpen && (
            <button
              type="button"
              onClick={() => setIsMobileSidebarOpen(false)}
              className="md:hidden rounded-xs p-1 text-[var(--text-muted)] hover:bg-[var(--surface-hover)]"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>
      </div>

      {/* 2. Quick Search & Command Palette Trigger */}
      <div className="px-2.5 pt-2.5">
        <button
          type="button"
          onClick={() => {
            window.dispatchEvent(new CustomEvent('mindspace:open-omnibar'));
          }}
          className="flex h-7 w-full items-center justify-between rounded-[var(--theme-radius-control)] border-[length:var(--theme-border-width,1px)] border-[var(--border)] bg-[var(--surface-well)] px-2 text-xs text-[var(--text-muted)] hover:border-[var(--primary)] hover:bg-[var(--surface-hover)] transition-colors cursor-pointer"
        >
          <div className="flex items-center gap-2">
            <Search className="h-3.5 w-3.5 text-[var(--text-muted)]" />
            <span className="font-mono text-[10.5px] uppercase tracking-[0.06em]">Search...</span>
          </div>
          <kbd>⌘K</kbd>
        </button>
      </div>

      {/* 3. Navigation List */}
      <div className="flex-1 overflow-y-auto px-2 py-2.5 space-y-0.5">
        {/* My Saves */}
        <Link
          to="/"
          className={`flex w-full items-center justify-between rounded-[var(--theme-radius-control)] px-2.5 py-1.5 font-medium transition-colors ${
            location.pathname === '/'
              ? 'bg-[var(--surface-hover)] text-[var(--text-primary)] border-l-2 border-l-[var(--primary)] border border-[var(--border)]'
              : 'text-[var(--text-secondary)] hover:bg-[var(--surface-hover)] hover:text-[var(--text-primary)] border border-transparent'
          }`}
        >
          <div className="flex items-center gap-2">
            <Home className="h-3.5 w-3.5 text-[var(--text-muted)]" />
            <span>My Saves</span>
          </div>
        </Link>

        {/* Unorganized */}
        <Link
          to="/unorganized"
          className={`flex w-full items-center justify-between rounded-[var(--theme-radius-control)] px-2.5 py-1.5 font-medium transition-colors cursor-pointer ${
            location.pathname === '/unorganized'
              ? 'bg-[var(--surface-hover)] text-[var(--text-primary)] border-l-2 border-l-[var(--primary)] border border-[var(--border)]'
              : 'text-[var(--text-secondary)] hover:bg-[var(--surface-hover)] hover:text-[var(--text-primary)] border border-transparent'
          }`}
        >
          <div className="flex items-center gap-2">
            <Layers className="h-3.5 w-3.5 text-[var(--text-muted)]" />
            <span>Unorganized</span>
          </div>
          {unorganizedCount > 0 && (
            <span className="font-mono text-[10px] text-[var(--text-muted)] bg-[var(--surface-well)] border border-[var(--border-subtle)] px-1.5 py-0.2">
              {unorganizedCount}
            </span>
          )}
        </Link>

        {/* Workspaces Section */}
        <div className="pt-3">
          <div className="flex items-center justify-between px-2 pb-1 font-mono text-[10px] font-medium tracking-[0.14em] text-[var(--text-muted)] uppercase">
            <span>Workspaces</span>
            <button
              type="button"
              onClick={() => setIsCreateOpen(true)}
              title="Create Workspace"
              className="rounded-xs p-0.5 text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--surface-hover)] transition-colors cursor-pointer"
            >
              <Plus className="h-3 w-3" />
            </button>
          </div>

          <div className="space-y-0.5 pt-0.5">
            {isLoadingWorkspaces && (
              <div className="px-2 py-1 text-[11px] text-[var(--text-muted)]">
                Loading...
              </div>
            )}

            {!isLoadingWorkspaces && workspaces.length === 0 && (
              <div className="rounded-md px-2 py-1.5 text-center text-[11px] text-[var(--text-muted)]">
                No workspaces yet
              </div>
            )}

            {!isLoadingWorkspaces &&
              workspaces.map((ws) => (
                <SidebarWorkspaceItem
                  key={ws.id}
                  workspace={ws}
                  isActive={currentWorkspaceId === ws.id}
                  isMenuOpen={activeMenuWorkspaceId === ws.id}
                  isDragOver={dragOverWorkspaceId === ws.id}
                  onToggleMenu={setActiveMenuWorkspaceId}
                  onEditWorkspace={(w) => setEditingWorkspace(w)}
                  onDeleteWorkspace={(w) => setDeletingWorkspace(w)}
                  onDragOverWorkspace={(e, id) => {
                    e.preventDefault();
                    e.dataTransfer.dropEffect = 'move';
                    if (dragOverWorkspaceId !== id) setDragOverWorkspaceId(id);
                  }}
                  onDragLeaveWorkspace={() => {
                    setDragOverWorkspaceId(null);
                  }}
                  onDropOnWorkspace={handleDropOnWorkspace}
                  activeResourceId={activeResourceId}
                  onSelectResource={onSelectResource}
                />
              ))}
          </div>
        </div>
      </div>

      {/* 4. Footer: User, Sync, Theme */}
      <div className="border-t border-[var(--border-subtle)] p-2">
        <div className="flex items-center justify-between gap-1">
          <Link
            to="/settings"
            search={{ tab: 'profile' }}
            title="Account & Profile Settings (Ctrl+,)"
            className="flex min-w-0 flex-1 items-center gap-2 rounded-[var(--theme-radius-control)] px-1 py-0.5 hover:bg-[var(--surface-hover)] transition-colors"
          >
            {user.image ? (
              <img
                src={user.image}
                alt={user.name || ''}
                className="h-6 w-6 shrink-0 rounded-full border border-[var(--border)] object-cover"
              />
            ) : (
              <div className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[var(--surface-subtle)] border border-[var(--border)] font-mono text-[10px] font-semibold text-[var(--text-primary)]">
                {userInitial}
              </div>
            )}
            <div className="min-w-0 flex-1">
              <div className="truncate font-medium text-[var(--text-primary)]">
                {user.name || 'Account'}
              </div>
            </div>
          </Link>

          <div className="flex items-center gap-1 shrink-0">
            <Link
              to="/settings"
              search={{ tab: 'appearance' }}
              title="Appearance & Theme Settings (Ctrl+Shift+T)"
              aria-label="Appearance & Theme Settings"
              className="flex h-6 w-6 items-center justify-center rounded-[var(--theme-radius-control)] text-[var(--text-muted)] hover:bg-[var(--surface-hover)] hover:text-[var(--primary)] transition-colors"
            >
              <Palette className="h-3.5 w-3.5" />
            </Link>
            <ThemeToggle className="h-6 w-6" />
            <button
              type="button"
              onClick={() => setIsLogoutModalOpen(true)}
              title="Sign out"
              className="flex h-6 w-6 items-center justify-center rounded-[var(--theme-radius-control)] text-[var(--text-muted)] hover:bg-[var(--surface-hover)] hover:text-rose-500 transition-colors cursor-pointer"
            >
              <LogOut className="h-3 w-3" />
            </button>
          </div>
        </div>
      </div>
    </aside>
  );

  return (
    <ExplorerModalProvider
      workspaceId={currentWorkspaceId || ''}
      currentFolderId={currentFolderId}
    >
      <QuickCaptureProvider
        currentWorkspaceId={currentWorkspaceId}
        currentFolderId={currentFolderId}
      >
        <div className="flex h-screen w-screen overflow-hidden bg-[var(--background)] text-[var(--text-primary)]">
        {/* Collapsed Sidebar Restore Tab */}
        {isSidebarCollapsed && (
          <div className="ds-sidebar hidden md:flex flex-col items-center border-r border-[var(--border)] bg-[var(--surface)] py-2 px-1 shrink-0 z-30">
            <button
              type="button"
              onClick={toggleSidebar}
              title="Expand sidebar (Ctrl+B)"
              className="flex h-7 w-7 items-center justify-center rounded-md text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--surface-hover)] transition-colors cursor-pointer"
            >
              <PanelLeftOpen className="h-4 w-4" />
            </button>
          </div>
        )}

        {/* Desktop Sidebar */}
        {!isSidebarCollapsed && (
          <div className="hidden md:flex">{customSidebar || defaultSidebarContent}</div>
        )}

        {/* Mobile Sidebar Overlay */}
        {isMobileSidebarOpen && (
          <div className="fixed inset-0 z-50 flex md:hidden">
            <div
              className="fixed inset-0 bg-black/60 backdrop-blur-xs"
              onClick={() => setIsMobileSidebarOpen(false)}
            />
            <div className="relative z-10">{customSidebar || defaultSidebarContent}</div>
          </div>
        )}

        {/* Main Content Area */}
        <div className="flex flex-1 flex-col overflow-hidden">
          {/* Mobile Header Bar with Hamburger */}
          <div className="flex h-11 items-center justify-between border-b-[length:var(--theme-border-width,1px)] border-[var(--border)] px-3 bg-[var(--surface)] md:hidden">
            <button
              type="button"
              onClick={() => setIsMobileSidebarOpen(true)}
              className="rounded p-1 text-[var(--text-muted)] hover:bg-[var(--surface-hover)] hover:text-[var(--text-primary)]"
            >
              <Menu className="h-4 w-4" />
            </button>
            <div className="flex items-center gap-1.5">
              <MindSpaceLogo size={20} />
              <span className="font-serif text-base text-[var(--text-primary)]">MindSpace</span>
            </div>
            <div className="flex items-center gap-1.5">
              <SyncStatusPill />
              <Link
                to="/settings"
                search={{ tab: 'appearance' }}
                title="Appearance & Theme Settings"
                aria-label="Appearance & Theme Settings"
                className="flex h-6 w-6 items-center justify-center rounded-[var(--theme-radius-control)] text-[var(--text-muted)] hover:bg-[var(--surface-hover)] hover:text-[var(--primary)] transition-colors"
              >
                <Palette className="h-3.5 w-3.5" />
              </Link>
              <ThemeToggle className="h-6 w-6" />
            </div>
          </div>

          {/* Split Content Area: Resource Viewer & Whiteboard Split Dock */}
          <div className="flex flex-1 flex-row min-w-0 overflow-hidden relative">
            <main
              className={`ds-sheet flex flex-col min-w-0 overflow-hidden transition-all duration-150 ${
                isDockOpen && isDockExpanded ? 'hidden' : 'flex-1'
              }`}
            >
              {isDesktop && session?.user && !isDesktopDbReady ? <AppLoadingScreen fullScreen={false} /> : children}
            </main>

            <ScratchpadSplitDock workspaceId={currentWorkspaceId || ''} />
          </div>
        </div>

        {/* Modal Dialogs */}
        <CreateWorkspaceDialog
          isOpen={isCreateOpen}
          onClose={() => setIsCreateOpen(false)}
          onCreated={(newWs) => {
            navigate({
              to: '/workspaces/$workspaceId',
              params: { workspaceId: newWs.id },
            });
          }}
        />

        <RenameWorkspaceDialog
          workspace={editingWorkspace}
          isOpen={!!editingWorkspace}
          onClose={() => setEditingWorkspace(null)}
        />

        <DeleteWorkspaceDialog
          workspace={deletingWorkspace}
          isOpen={!!deletingWorkspace}
          onClose={() => setDeletingWorkspace(null)}
          onDeleted={() => {
            if (deletingWorkspace && currentWorkspaceId === deletingWorkspace.id) {
              navigate({ to: '/' });
            }
          }}
        />

        <LogoutModal
          isOpen={isLogoutModalOpen}
          onClose={() => setIsLogoutModalOpen(false)}
        />

        <UploadManagerDrawer />
        <ToastContainer />
      </div>
    </QuickCaptureProvider>
  </ExplorerModalProvider>
  );
}
