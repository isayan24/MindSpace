import { Fragment, useState, useEffect } from 'react';
import { createFileRoute, Link, useNavigate } from '@tanstack/react-router';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useSession } from '../lib/auth-client';
import { api, type WorkspaceItem, type ResourceItem } from '../lib/api';
import { useStoredViewMode } from '../lib/view-mode';
import { AppShell } from '../components/layout/AppShell';
import { AppLoadingScreen } from '../components/layout/AppLoadingScreen';
import { CreateWorkspaceDialog, CanvasWorkspaceContents } from '../features/workspaces';
import { useFolderTreeState } from '../features/folders';
import { ContainerIcon, ContainerIconBox } from '../features/explorer';
import { resolveFolderColor } from '../features/explorer/components/ContainerIcon';
import {
  useExplorerSelection,
  useOptimisticMove,
  decodeBatchDragData,
  BatchActionDock,
  BatchMoveDialog,
  BatchDeleteDialog,
} from '../features/explorer';
import { CanvasViewer } from '../features/navigation/components/CanvasViewer';
import { useWorkspaceTabs } from '../features/browser/hooks/useWorkspaceTabs';
import { SyncStatusPill } from '../features/sync';
import {
  ResourceCard,
  SaveUrlDialog,
  SaveTextDialog,
  SaveImageDialog,
  EditResourceDialog,
  DeleteResourceDialog,
  MoveResourceDialog,
  ViewModeToggle,
} from '../features/resources';
import {
  Bookmark,
  Folder,
  Plus,
  Layers,
  ChevronRight,
  ArrowRight,
  FolderInput,
  Search,
} from 'lucide-react';

interface HomeSearchParams {
  preview?: string;
}

export const Route = createFileRoute('/')({
  validateSearch: (search: Record<string, unknown>): HomeSearchParams => {
    return {
      preview: typeof search.preview === 'string' ? search.preview : undefined,
    };
  },
  component: HomePage,
});

const EMPTY_WORKSPACES: WorkspaceItem[] = Object.freeze([]) as unknown as WorkspaceItem[];
const EMPTY_RESOURCES: ResourceItem[] = Object.freeze([]) as unknown as ResourceItem[];

function HomePage() {
  const { data: session, isPending } = useSession();
  const navigate = useNavigate();
  const search = Route.useSearch();
  const activePreviewId = search.preview || null;

  // Multi-view mode with SSR-safe canonical localStorage persistence
  const [activeView, handleViewChange] = useStoredViewMode('cards');

  // Keyboard shortcut 1, 2, 3 for view mode
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement;
      if (
        target.tagName === 'INPUT' ||
        target.tagName === 'TEXTAREA' ||
        target.isContentEditable ||
        document.querySelector('[role="dialog"], [aria-modal="true"]')
      ) {
        return;
      }
      if (e.key === '1') {
        handleViewChange('headlines');
      } else if (e.key === '2') {
        handleViewChange('list');
      } else if (e.key === '3') {
        handleViewChange('cards');
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  const [isCreateWorkspaceOpen, setIsCreateWorkspaceOpen] = useState(false);
  const [isSaveUrlOpen, setIsSaveUrlOpen] = useState(false);
  const [isSaveTextOpen, setIsSaveTextOpen] = useState(false);
  const [isSaveImageOpen, setIsSaveImageOpen] = useState(false);

  // Persistent right panel toggle state for preview inspector
  const [isRightPanelOpen, setIsRightPanelOpen] = useState<boolean>(() => {
    try {
      const saved = (localStorage.getItem('mindspace:right_panel_open') ?? localStorage.getItem('secondbrain:right_panel_open'));
      return saved !== null ? saved === 'true' : true;
    } catch {
      return true;
    }
  });

  const toggleRightPanel = () => {
    setIsRightPanelOpen((prev) => {
      const next = !prev;
      try {
        localStorage.setItem('mindspace:right_panel_open', String(next));
      } catch {}
      return next;
    });
  };

  // Modal states for resource actions
  const [editingResource, setEditingResource] = useState<ResourceItem | null>(null);
  const [movingResource, setMovingResource] = useState<ResourceItem | null>(null);
  const [deletingResource, setDeletingResource] = useState<ResourceItem | null>(null);

  // Selection and Batch States
  const { moveOptimistic } = useOptimisticMove();
  const {
    totalCount: selectedTotalCount,
    selectedResourceIds,
    selectedFolderIds,
    selectAll,
    clearSelection,
    hasSelection,
    toggleResource,
  } = useExplorerSelection();

  const [isBatchMoveOpen, setIsBatchMoveOpen] = useState(false);
  const [isBatchDeleteOpen, setIsBatchDeleteOpen] = useState(false);

  // Keyboard shortcuts for batch operations on Home page
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement;
      if (
        target.tagName === 'INPUT' ||
        target.tagName === 'TEXTAREA' ||
        target.isContentEditable ||
        document.querySelector('[role="dialog"], [aria-modal="true"]')
      ) {
        return;
      }

      if (e.key === 'Escape' && hasSelection) {
        e.preventDefault();
        clearSelection();
        return;
      }

      if (e.key.toLowerCase() === 'm' && hasSelection && !e.metaKey && !e.ctrlKey) {
        e.preventDefault();
        setIsBatchMoveOpen(true);
        return;
      }

      if ((e.key === 'Delete' || e.key === 'Backspace') && hasSelection) {
        e.preventDefault();
        setIsBatchDeleteOpen(true);
        return;
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [hasSelection, clearSelection]);

  // Queries
  const queryClient = useQueryClient();
  const treeState = useFolderTreeState('canvas');
  const [dragOverWorkspaceId, setDragOverWorkspaceId] = useState<string | null>(null);

  const handleDropOnWorkspace = (e: React.DragEvent, targetWs: WorkspaceItem) => {
    e.preventDefault();
    setDragOverWorkspaceId(null);
    const batch = decodeBatchDragData(e);
    if (batch && (batch.resourceIds.length > 0 || batch.folderIds.length > 0)) {
      moveOptimistic({
        resourceIds: batch.resourceIds,
        folderIds: batch.folderIds,
        target: {
          workspaceId: targetWs.id,
          parentNodeId: null,
        },
        destinationName: targetWs.name,
      });
    }
  };

  const { data: workspaces = EMPTY_WORKSPACES, isLoading: isLoadingWorkspaces } = useQuery<WorkspaceItem[]>({
    queryKey: ['workspaces'],
    queryFn: api.workspaces.list,
    enabled: !!session?.user,
  });

  const { data: unorganizedResources = EMPTY_RESOURCES, isLoading: isLoadingResources } = useQuery<ResourceItem[]>({
    queryKey: ['resources', 'unorganized'],
    queryFn: () => api.resources.list({ workspaceId: null }),
    enabled: !!session?.user,
  });

  // Query resource for inline CanvasViewer inspection
  const { data: fetchedPreviewResource } = useQuery<ResourceItem>({
    queryKey: ['resource', activePreviewId],
    queryFn: () => api.resources.get(activePreviewId!),
    enabled: Boolean(activePreviewId),
    staleTime: 1000 * 60 * 5,
  });

  const resolvedActiveResource = activePreviewId
    ? unorganizedResources.find((r) => r.id === activePreviewId) || fetchedPreviewResource || null
    : null;

  const {
    activeTab,
    createTab,
    clearActiveTab,
    closeTab,
    updateTab,
  } = useWorkspaceTabs('unorganized');

  const handleSelectResource = (res: ResourceItem) => {
    clearActiveTab();
    queryClient.setQueryData(['resource', res.id], res);
    navigate({
      to: '/',
      search: { preview: res.id },
    });
  };

  const handleClosePreview = () => {
    clearActiveTab();
    navigate({
      to: '/',
      search: {},
    });
  };

  useEffect(() => {
    const handleOpenUrlInTab = (e: Event) => {
      const url = (e as CustomEvent<{ url?: string }>).detail?.url;
      if (url) {
        if (activePreviewId) {
          navigate({ to: '/', search: {} });
        }
        createTab(url);
      }
    };
    window.addEventListener('mindspace:open-url-in-tab', handleOpenUrlInTab);
    return () => window.removeEventListener('mindspace:open-url-in-tab', handleOpenUrlInTab);
  }, [activePreviewId, createTab, navigate]);

  useEffect(() => {
    if (!isPending && !session?.user) {
      navigate({ to: '/login', replace: true });
    }
  }, [isPending, session?.user, navigate]);

  if (isPending || !session?.user) {
    return <AppLoadingScreen />;
  }

  const isLoading = isLoadingWorkspaces || isLoadingResources;
  const isCompletelyEmpty = !isLoading && workspaces.length === 0 && unorganizedResources.length === 0;

  return (
    <AppShell
      onSelectResource={handleSelectResource}
      activeResourceId={activePreviewId}
    >
      <CanvasViewer
        previewResource={resolvedActiveResource}
        resources={unorganizedResources}
        activeTab={activeTab}
        onCloseTab={closeTab}
        onDeselectTab={clearActiveTab}
        onUpdateTab={updateTab}
        onCreateTab={createTab}
        workspaceId={resolvedActiveResource?.workspaceId || ''}
        currentFolderId={resolvedActiveResource?.parentNodeId}
        isRightPanelOpen={isRightPanelOpen}
        onToggleRightPanel={toggleRightPanel}
        onClosePreview={handleClosePreview}
        onSelectResource={handleSelectResource}
        onEditResource={(res) => setEditingResource(res)}
        onMoveResource={(res) => setMovingResource(res)}
        onDeleteResource={(res) => setDeletingResource(res)}
        defaultViewChildren={
          <div className="flex h-full flex-col overflow-hidden">
            {/* Precision Top Toolbar */}
            <header className="flex h-12 shrink-0 items-center justify-between border-b border-[var(--border-subtle)] px-4 bg-[var(--scrim)] backdrop-blur-[9px] text-xs select-none">
              <div className="flex items-center gap-2 text-[var(--text-muted)]">
                <span className="font-mono text-[11px] uppercase tracking-[0.12em] font-medium text-[var(--text-primary)]">My Saves</span>
                <SyncStatusPill />
              </div>

              <div className="flex items-center gap-2">
                {/* Multi-view Mode Toggle */}
                <ViewModeToggle viewMode={activeView} onChange={handleViewChange} />

                {/* Quick Capture / Command Bar Button */}
                <button
                  type="button"
                  onClick={() => window.dispatchEvent(new CustomEvent('mindspace:open-omnibar'))}
                  className="flex h-8 items-center gap-1.5 rounded-control border border-[var(--border)] bg-transparent px-2.5 font-mono text-[10.5px] uppercase tracking-[0.06em] font-medium text-[var(--text-primary)] hover:border-[var(--primary)] hover:bg-[var(--surface-hover)] transition-colors cursor-pointer"
                >
                  <Search className="h-3 w-3 text-[var(--text-muted)]" />
                  <span className="hidden sm:inline">Command</span>
                  <kbd className="text-[9px]">⌘K</kbd>
                </button>

                {/* Create Workspace */}
                <button
                  type="button"
                  onClick={() => setIsCreateWorkspaceOpen(true)}
                  className="flex h-8 items-center gap-1 rounded-control border border-[var(--primary)] bg-[var(--primary)] px-3 font-mono text-[10.5px] uppercase tracking-[0.06em] font-semibold text-[var(--on-primary)] hover:bg-[var(--primary-hover)] hover:border-[var(--primary-hover)] transition-colors cursor-pointer"
                >
                  <Plus className="h-3 w-3" />
                  <span>Workspace</span>
                </button>
              </div>
            </header>

            {/* Main Container Body */}
            <div className="flex-1 overflow-y-auto p-5 md:p-7">
              <div className="mx-auto max-w-5xl space-y-6">
                {/* Header Summary */}
                <div className="border-b border-[var(--border-subtle)] pb-4">
                  <h1 className="font-serif text-3xl font-normal leading-none tracking-[-0.01em] text-[var(--text-primary)]">
                    My Saves
                  </h1>
                  <p className="mt-2 font-mono text-[10.5px] uppercase tracking-[0.12em] text-[var(--text-muted)]">
                    {workspaces.length} {workspaces.length === 1 ? 'workspace' : 'workspaces'} · {unorganizedResources.length} unorganized {unorganizedResources.length === 1 ? 'save' : 'saves'}
                  </p>
                </div>

                {/* Completely Empty State */}
                {isCompletelyEmpty && (
                  <div className="reg-plate flex flex-col items-center justify-center py-14 px-6 text-center">
                    <div className="flex h-10 w-10 items-center justify-center bg-[var(--surface-well)] border border-[var(--border)] text-[var(--text-muted)]">
                      <Bookmark className="h-5 w-5 text-[var(--primary)]" />
                    </div>
                    <h2 className="mt-4 font-serif text-2xl font-normal text-[var(--text-primary)]">
                      No items saved yet
                    </h2>
                    <p className="mt-1.5 max-w-sm text-xs text-[var(--text-secondary)] leading-relaxed">
                      Save your first URL or note using the command bar or create a workspace to structure your knowledge.
                    </p>
                    <div className="mt-6 flex items-center gap-2.5">
                      <button
                        type="button"
                        onClick={() => window.dispatchEvent(new CustomEvent('mindspace:open-omnibar'))}
                        className="btn-editorial py-1.5 px-3"
                      >
                        <Plus className="h-3.5 w-3.5" />
                        <span>Quick Capture (⌘K)</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setIsCreateWorkspaceOpen(true)}
                        className="btn-editorial-ghost py-1.5 px-3"
                      >
                        <Folder className="h-3.5 w-3.5 text-[var(--container)]" />
                        <span>New Workspace</span>
                      </button>
                    </div>
                  </div>
                )}

                {/* Content Present: Show Workspaces & Unorganized Sections */}
                {!isCompletelyEmpty && (
                  <div className="space-y-7">
                    {/* 1. Workspaces Section */}
                    <div className="space-y-2.5">
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                          <Folder className="h-3.5 w-3.5 text-amber-500/80" />
                          <span>Workspaces ({workspaces.length})</span>
                        </div>
                        <button
                          type="button"
                          onClick={() => setIsCreateWorkspaceOpen(true)}
                          className="flex items-center gap-1 text-[11px] font-medium text-[var(--primary)] hover:underline cursor-pointer"
                        >
                          <Plus className="h-3 w-3" />
                          <span>New Workspace</span>
                        </button>
                      </div>

                      {workspaces.length === 0 ? (
                        <div className="rounded-lg border border-dashed border-[var(--border)] bg-[var(--surface-subtle)] p-4 text-center text-xs text-[var(--text-muted)]">
                          No workspaces yet. Create one to organize folders.
                        </div>
                      ) : activeView === 'headlines' ? (
                        /* Headlines Sub-Table for Workspaces */
                        <div className="rounded-lg border border-[var(--border)] bg-[var(--surface)] divide-y divide-[var(--border-subtle)] overflow-hidden">
                          {workspaces.map((ws) => {
                            const isExpanded = treeState.isExpanded(ws.id);
                            return (
                              <Fragment key={ws.id}>
                                <div className="group relative flex h-9 items-center justify-between gap-3 px-2.5 text-xs transition-colors hover:bg-[var(--surface-hover)] select-none">
                                  <div className="flex items-center gap-2 min-w-0 flex-1">
                                    <button
                                      type="button"
                                      onClick={(e) => {
                                        e.preventDefault();
                                        e.stopPropagation();
                                        treeState.toggle(ws.id);
                                      }}
                                      title={isExpanded ? 'Collapse workspace' : 'Expand workspace'}
                                      className="flex h-5 w-5 shrink-0 items-center justify-center rounded hover:bg-[var(--surface-subtle)] text-[var(--text-muted)] hover:text-[var(--text-primary)] transition-colors cursor-pointer -ml-1"
                                    >
                                      <ChevronRight
                                        className={`h-3.5 w-3.5 transition-transform duration-150 ${
                                          isExpanded ? 'rotate-90 text-[var(--text-primary)]' : ''
                                        }`}
                                      />
                                    </button>

                                    <Link
                                      to="/workspaces/$workspaceId"
                                      params={{ workspaceId: ws.id }}
                                      className="flex items-center gap-2 min-w-0 flex-1 cursor-pointer"
                                    >
                                      <ContainerIcon
                                        icon={ws.icon}
                                        color={ws.color}
                                        className="h-3.5 w-3.5 shrink-0"
                                      />
                                      <span className="truncate font-semibold text-[var(--text-primary)] group-hover:text-[var(--primary)] transition-colors">
                                        {ws.name}
                                      </span>
                                      <span className="shrink-0 font-mono text-[10.5px] text-[var(--text-muted)] bg-[var(--surface-subtle)] border border-[var(--border-subtle)] px-1.5 py-0.2 rounded-xs">
                                        {ws._count?.resources ?? 0} {ws._count?.resources === 1 ? 'item' : 'items'}
                                      </span>
                                    </Link>
                                  </div>

                                  <Link
                                    to="/workspaces/$workspaceId"
                                    params={{ workspaceId: ws.id }}
                                    className="flex items-center gap-1 font-mono text-[11px] text-[var(--text-muted)] hover:text-[var(--text-primary)] transition-colors"
                                  >
                                    <span>Open</span>
                                    <ChevronRight className="h-3 w-3" />
                                  </Link>
                                </div>

                                {isExpanded && (
                                  <CanvasWorkspaceContents
                                    workspace={ws}
                                    viewMode="headlines"
                                    onSelectResource={handleSelectResource}
                                    onEditResource={(r) => setEditingResource(r)}
                                    onMoveResource={(r) => setMovingResource(r)}
                                    onDeleteResource={(r) => setDeletingResource(r)}
                                    onClose={() => treeState.collapse(ws.id)}
                                  />
                                )}
                              </Fragment>
                            );
                          })}
                        </div>
                      ) : activeView === 'list' ? (
                        /* List View for Workspaces */
                        <div className="rounded-lg border border-[var(--border)] bg-[var(--surface)] divide-y divide-[var(--border-subtle)] overflow-hidden">
                          {workspaces.map((ws) => {
                            const isExpanded = treeState.isExpanded(ws.id);
                            return (
                              <Fragment key={ws.id}>
                                <div className="group relative flex items-center justify-between px-3 py-2 transition-colors hover:bg-[var(--surface-hover)] select-none">
                                  <div className="flex items-center gap-2.5 min-w-0 flex-1">
                                    <button
                                      type="button"
                                      onClick={(e) => {
                                        e.preventDefault();
                                        e.stopPropagation();
                                        treeState.toggle(ws.id);
                                      }}
                                      title={isExpanded ? 'Collapse workspace' : 'Expand workspace'}
                                      className="flex h-7 w-6 shrink-0 items-center justify-center rounded hover:bg-[var(--surface-subtle)] text-[var(--text-muted)] hover:text-[var(--text-primary)] transition-colors cursor-pointer -ml-1"
                                    >
                                      <ChevronRight
                                        className={`h-4 w-4 transition-transform duration-150 ${
                                          isExpanded ? 'rotate-90 text-[var(--text-primary)]' : ''
                                        }`}
                                      />
                                    </button>

                                    <Link
                                      to="/workspaces/$workspaceId"
                                      params={{ workspaceId: ws.id }}
                                      className="flex items-center gap-3 min-w-0 flex-1 cursor-pointer"
                                    >
                                      <div
                                        className="relative h-12 w-16 shrink-0 overflow-hidden rounded-md border flex items-center justify-center select-none shadow-2xs"
                                        style={{
                                          backgroundColor: resolveFolderColor(ws.color).bg,
                                          borderColor: resolveFolderColor(ws.color).border,
                                          color: resolveFolderColor(ws.color).text,
                                        }}
                                      >
                                        <ContainerIcon icon={ws.icon} color={ws.color} className="h-5 w-5" />
                                      </div>
                                      <div className="min-w-0 flex-1 space-y-0.5">
                                        <span className="truncate text-xs font-semibold text-[var(--text-primary)] group-hover:text-[var(--primary)] transition-colors block">
                                          {ws.name}
                                        </span>
                                        <span className="font-mono text-[10.5px] text-[var(--text-muted)]">
                                          {ws._count?.resources ?? 0} resources
                                        </span>
                                      </div>
                                    </Link>
                                  </div>

                                  <Link
                                    to="/workspaces/$workspaceId"
                                    params={{ workspaceId: ws.id }}
                                    className="flex items-center gap-1 font-mono text-[11px] text-[var(--text-muted)] hover:text-[var(--text-primary)] transition-colors px-2 py-1 rounded hover:bg-[var(--surface-subtle)]"
                                  >
                                    <span>Open</span>
                                    <ChevronRight className="h-3 w-3" />
                                  </Link>
                                </div>

                                {isExpanded && (
                                  <CanvasWorkspaceContents
                                    workspace={ws}
                                    viewMode="list"
                                    onSelectResource={handleSelectResource}
                                    onEditResource={(r) => setEditingResource(r)}
                                    onMoveResource={(r) => setMovingResource(r)}
                                    onDeleteResource={(r) => setDeletingResource(r)}
                                    onClose={() => treeState.collapse(ws.id)}
                                  />
                                )}
                              </Fragment>
                            );
                          })}
                        </div>
                      ) : (
                        /* Cards View for Workspaces */
                        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
                          {workspaces.map((ws) => {
                            const isDragOver = dragOverWorkspaceId === ws.id;
                            const isExpanded = treeState.isExpanded(ws.id);

                            return (
                              <Fragment key={ws.id}>
                                <div
                                  onDragOver={(e) => {
                                    e.preventDefault();
                                    e.dataTransfer.dropEffect = 'move';
                                    if (dragOverWorkspaceId !== ws.id) setDragOverWorkspaceId(ws.id);
                                  }}
                                  onDragLeave={(e) => {
                                    if (!e.currentTarget.contains(e.relatedTarget as Node)) {
                                      setDragOverWorkspaceId(null);
                                    }
                                  }}
                                  onDrop={(e) => handleDropOnWorkspace(e, ws)}
                                  className={`relative group rounded-lg transition-all ${
                                    isDragOver
                                      ? 'ring-2 ring-dashed ring-[var(--primary)] bg-[var(--primary-soft)] scale-[1.01]'
                                      : ''
                                  }`}
                                >
                                  <div className="flex items-center justify-between rounded-lg border border-[var(--border)] bg-[var(--surface)] p-3 hover:border-[var(--text-muted)]/30 hover:bg-[var(--surface-hover)] transition-all">
                                    <div className="flex items-center gap-2 min-w-0 flex-1">
                                      {/* Chevron Expand Button */}
                                      <button
                                        type="button"
                                        onClick={(e) => {
                                          e.preventDefault();
                                          e.stopPropagation();
                                          treeState.toggle(ws.id);
                                        }}
                                        title={isExpanded ? 'Collapse workspace' : 'Expand workspace contents'}
                                        className="flex h-6 w-6 shrink-0 items-center justify-center rounded hover:bg-[var(--surface-subtle)] text-[var(--text-muted)] hover:text-[var(--text-primary)] transition-colors cursor-pointer -ml-1"
                                      >
                                        <ChevronRight
                                          className={`h-4 w-4 transition-transform duration-150 ${
                                            isExpanded ? 'rotate-90 text-[var(--text-primary)]' : ''
                                          }`}
                                        />
                                      </button>

                                      <Link
                                        to="/workspaces/$workspaceId"
                                        params={{ workspaceId: ws.id }}
                                        className="flex items-center gap-2.5 min-w-0 flex-1 cursor-pointer"
                                      >
                                        <ContainerIconBox icon={ws.icon} color={ws.color} size="sm" />
                                        <div className="min-w-0">
                                          <h3 className="truncate text-xs font-semibold text-[var(--text-primary)] group-hover:text-[var(--primary)] transition-colors">
                                            {ws.name}
                                          </h3>
                                          <p className="font-mono text-[10.5px] text-[var(--text-muted)]">
                                            {ws._count?.resources ?? 0} resources
                                          </p>
                                        </div>
                                      </Link>
                                    </div>

                                    <Link
                                      to="/workspaces/$workspaceId"
                                      params={{ workspaceId: ws.id }}
                                      className="text-[var(--text-muted)] group-hover:text-[var(--primary)] group-hover:translate-x-0.5 transition-all shrink-0 p-1 cursor-pointer"
                                    >
                                      <ChevronRight className="h-3.5 w-3.5" />
                                    </Link>
                                  </div>

                                  {/* Drop Indicator Overlay Badge */}
                                  {isDragOver && (
                                    <div className="pointer-events-none absolute inset-0 flex items-center justify-center rounded-card bg-[var(--primary-soft)] border border-dashed border-[var(--primary)] backdrop-blur-xs z-20">
                                      <span className="flex items-center gap-1 rounded-control bg-[var(--primary)] px-2.5 py-1 font-mono text-[10px] uppercase tracking-[0.06em] font-semibold text-[var(--on-primary)]">
                                        <FolderInput className="h-3 w-3" />
                                        <span>Move into {ws.name}</span>
                                      </span>
                                    </div>
                                  )}
                                </div>

                                {isExpanded && (
                                  <CanvasWorkspaceContents
                                    workspace={ws}
                                    viewMode="cards"
                                    onSelectResource={handleSelectResource}
                                    onEditResource={(r) => setEditingResource(r)}
                                    onMoveResource={(r) => setMovingResource(r)}
                                    onDeleteResource={(r) => setDeletingResource(r)}
                                    onClose={() => treeState.collapse(ws.id)}
                                  />
                                )}
                              </Fragment>
                            );
                          })}
                        </div>
                      )}
                    </div>

                    {/* 2. Unorganized Saves Section */}
                    <div className="space-y-2.5">
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                          <Layers className="h-3.5 w-3.5 text-[var(--text-muted)]" />
                          <span>Unorganized Saves ({unorganizedResources.length})</span>
                        </div>
                        <Link
                          to="/unorganized"
                          className="flex items-center gap-1 text-[11px] font-medium text-[var(--primary)] hover:underline cursor-pointer"
                        >
                          <span>View All Triage</span>
                          <ArrowRight className="h-3 w-3" />
                        </Link>
                      </div>

                      {unorganizedResources.length === 0 ? (
                        <div className="rounded-lg border border-dashed border-[var(--border)] bg-[var(--surface-subtle)]/50 p-4 text-center text-xs text-[var(--text-muted)]">
                          All saves are organized into workspaces.
                        </div>
                      ) : (
                        <div>
                          {activeView === 'headlines' ? (
                            <div className="rounded-lg border border-[var(--border)] bg-[var(--surface)] divide-y divide-[var(--border-subtle)] overflow-hidden">
                              {unorganizedResources.map((res) => (
                                <ResourceCard
                                  key={res.id}
                                  resource={res}
                                  viewMode="headlines"
                                  isSelected={selectedResourceIds.has(res.id)}
                                  onToggleSelect={(e) => {
                                    e.stopPropagation();
                                    toggleResource(res.id, e.shiftKey || e.metaKey || e.ctrlKey);
                                  }}
                                  onClick={handleSelectResource}
                                  onEdit={(r) => setEditingResource(r)}
                                  onMove={(r) => setMovingResource(r)}
                                  onDelete={(r) => setDeletingResource(r)}
                                />
                              ))}
                            </div>
                          ) : activeView === 'list' ? (
                            <div className="rounded-lg border border-[var(--border)] bg-[var(--surface)] divide-y divide-[var(--border-subtle)] overflow-hidden">
                              {unorganizedResources.map((res) => (
                                <ResourceCard
                                  key={res.id}
                                  resource={res}
                                  viewMode="list"
                                  isSelected={selectedResourceIds.has(res.id)}
                                  onToggleSelect={(e) => {
                                    e.stopPropagation();
                                    toggleResource(res.id, e.shiftKey || e.metaKey || e.ctrlKey);
                                  }}
                                  onClick={handleSelectResource}
                                  onEdit={(r) => setEditingResource(r)}
                                  onMove={(r) => setMovingResource(r)}
                                  onDelete={(r) => setDeletingResource(r)}
                                />
                              ))}
                            </div>
                          ) : (
                            <div className="grid grid-cols-[repeat(auto-fill,minmax(260px,1fr))] gap-3.5">
                              {unorganizedResources.map((res) => (
                                <ResourceCard
                                  key={res.id}
                                  resource={res}
                                  viewMode="cards"
                                  isSelected={selectedResourceIds.has(res.id)}
                                  onToggleSelect={(e) => {
                                    e.stopPropagation();
                                    toggleResource(res.id, e.shiftKey || e.metaKey || e.ctrlKey);
                                  }}
                                  onClick={handleSelectResource}
                                  onEdit={(r) => setEditingResource(r)}
                                  onMove={(r) => setMovingResource(r)}
                                  onDelete={(r) => setDeletingResource(r)}
                                />
                              ))}
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>
        }
      />

      {/* Workspace Dialog */}
      <CreateWorkspaceDialog
        isOpen={isCreateWorkspaceOpen}
        onClose={() => setIsCreateWorkspaceOpen(false)}
        onCreated={(newWs) => {
          navigate({
            to: '/workspaces/$workspaceId',
            params: { workspaceId: newWs.id },
          });
        }}
      />

      {/* Resource Action Dialogs */}
      {editingResource && (
        <EditResourceDialog
          resource={editingResource}
          isOpen={!!editingResource}
          onClose={() => setEditingResource(null)}
        />
      )}

      {movingResource && (
        <MoveResourceDialog
          resource={movingResource}
          isOpen={!!movingResource}
          onClose={() => setMovingResource(null)}
        />
      )}

      {deletingResource && (
        <DeleteResourceDialog
          resource={deletingResource}
          isOpen={!!deletingResource}
          onClose={() => setDeletingResource(null)}
        />
      )}

      {/* Save Resource Dialogs */}
      <SaveUrlDialog
        isOpen={isSaveUrlOpen}
        onClose={() => setIsSaveUrlOpen(false)}
        workspaceId=""
      />

      <SaveTextDialog
        isOpen={isSaveTextOpen}
        onClose={() => setIsSaveTextOpen(false)}
        workspaceId=""
      />

      <SaveImageDialog
        isOpen={isSaveImageOpen}
        onClose={() => setIsSaveImageOpen(false)}
        workspaceId=""
      />

      {/* Floating Batch Action Dock on Home Page */}
      {/* Floating Batch Action Dock on Home Page */}
      {hasSelection && (
        <BatchActionDock
          totalCount={selectedTotalCount}
          selectedResourceCount={selectedResourceIds.size}
          selectedFolderCount={selectedFolderIds.size}
          allSelected={
            unorganizedResources.length > 0 &&
            unorganizedResources.every((r) => selectedResourceIds.has(r.id))
          }
          onSelectAllToggle={() => {
            const allSelected =
              unorganizedResources.length > 0 &&
              unorganizedResources.every((r) => selectedResourceIds.has(r.id));
            if (allSelected) {
              clearSelection();
            } else {
              selectAll(
                [],
                unorganizedResources.map((r) => r.id)
              );
            }
          }}
          onOpenMove={() => setIsBatchMoveOpen(true)}
          onOpenDelete={() => setIsBatchDeleteOpen(true)}
          onClearSelection={clearSelection}
        />
      )}

      {/* Batch Dialogs */}
      <BatchMoveDialog
        isOpen={isBatchMoveOpen}
        onClose={() => setIsBatchMoveOpen(false)}
        currentWorkspaceId={undefined}
        resourceIds={Array.from(selectedResourceIds)}
        folderIds={Array.from(selectedFolderIds)}
        onSuccess={() => {
          clearSelection();
          setIsBatchMoveOpen(false);
        }}
      />

      <BatchDeleteDialog
        isOpen={isBatchDeleteOpen}
        onClose={() => setIsBatchDeleteOpen(false)}
        resourceIds={Array.from(selectedResourceIds)}
        folderIds={Array.from(selectedFolderIds)}
        onSuccess={() => {
          clearSelection();
          setIsBatchDeleteOpen(false);
        }}
      />
    </AppShell>
  );
}
