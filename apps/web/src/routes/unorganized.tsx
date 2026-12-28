import { useState, useCallback, useMemo, useEffect } from 'react';
import { createFileRoute, Link, useNavigate } from '@tanstack/react-router';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { api, type ResourceItem } from '../lib/api';
import { useStoredViewMode } from '../lib/view-mode';
import { toastStore } from '../components/ui/toast/toastStore';
import { AppShell } from '../components/layout/AppShell';
import { SyncStatusPill } from '../features/sync';
import { CanvasViewer } from '../features/navigation/components/CanvasViewer';
import { useWorkspaceTabs } from '../features/browser/hooks/useWorkspaceTabs';
import { ExplorerModalProvider, useOptimisticDelete, BatchMoveDialog } from '../features/explorer';
import {
  ResourceCard,
  ViewModeToggle,
  SaveUrlDialog,
  SaveTextDialog,
  SaveImageDialog,
  SaveFileDialog,
  EditResourceDialog,
  DeleteResourceDialog,
  MoveResourceDialog,
} from '../features/resources';
import { CreateWorkspaceDialog } from '../features/workspaces';
import { Dialog, DialogHeader, DialogFooter } from '../components/ui/Dialog';
import {
  Layers,
  ChevronRight,
  Plus,
  Link2,
  FileText,
  Image as ImageIcon,
  UploadCloud,
  CheckCircle2,
  FolderInput,
  FolderPlus,
  Trash2,
  X,
  Check,
  CheckSquare,
  Square,
} from 'lucide-react';

type UnorganizedSearch = {
  preview?: string;
};

export const Route = createFileRoute('/unorganized')({
  validateSearch: (search: Record<string, unknown>): UnorganizedSearch => ({
    preview: typeof search.preview === 'string' ? search.preview : undefined,
  }),
  component: UnorganizedPage,
});

const EMPTY_RESOURCES: ResourceItem[] = Object.freeze([]) as unknown as ResourceItem[];

function UnorganizedPage() {
  const navigate = useNavigate();
  const searchParams = Route.useSearch();
  const queryClient = useQueryClient();
  const { deleteOptimistic } = useOptimisticDelete();

  const [activeView, handleViewChange] = useStoredViewMode('cards');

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
  }, [handleViewChange]);

  // Dialog states for single resource actions
  const [saveUrlOpen, setSaveUrlOpen] = useState(false);
  const [saveTextOpen, setSaveTextOpen] = useState(false);
  const [saveImageOpen, setSaveImageOpen] = useState(false);
  const [saveFileOpen, setSaveFileOpen] = useState(false);
  const [editingResource, setEditingResource] = useState<ResourceItem | null>(null);
  const [deletingResource, setDeletingResource] = useState<ResourceItem | null>(null);
  const [movingResource, setMovingResource] = useState<ResourceItem | null>(null);

  // Multi-select and batch triage states
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [isBatchMoveOpen, setIsBatchMoveOpen] = useState(false);
  const [isGroupWorkspaceOpen, setIsGroupWorkspaceOpen] = useState(false);
  const [isBatchDeleteConfirmOpen, setIsBatchDeleteConfirmOpen] = useState(false);

  // Query unorganized resources
  const { data: resources = EMPTY_RESOURCES, isLoading: isLoadingResources } = useQuery<ResourceItem[]>({
    queryKey: ['resources', 'unorganized'],
    queryFn: () => api.resources.list({ workspaceId: null }),
  });

  // Active preview resource
  const previewResource = useMemo(() => {
    if (!searchParams.preview) return null;
    return resources.find((r) => r.id === searchParams.preview) || null;
  }, [resources, searchParams.preview]);

  const setPreview = useCallback(
    (resourceId: string | null) => {
      navigate({
        to: '/unorganized',
        search: (prev: UnorganizedSearch) => {
          const next = { ...prev };
          if (resourceId) {
            next.preview = resourceId;
          } else {
            delete next.preview;
          }
          return next;
        },
      });
    },
    [navigate],
  );

  // Tab management for web resources in unorganized
  const {
    activeTab,
    createTab,
    openResourceTab,
    clearActiveTab,
    closeTab,
    updateTab,
  } = useWorkspaceTabs('unorganized');

  // Persistent right details panel toggle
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

  const handleSelectResource = useCallback(
    (res: ResourceItem) => {
      // If it's a URL web resource, route it through the unified Tab system
      if (res.type === 'URL' && res.url) {
        setPreview(null);
        openResourceTab(res);
        return;
      }

      // Otherwise, preview Text note, Image, or File in Canvas inspector
      clearActiveTab();
      setPreview(res.id);
    },
    [clearActiveTab, openResourceTab, setPreview],
  );

  const handleClosePreview = useCallback(() => {
    setPreview(null);
    clearActiveTab();
  }, [clearActiveTab, setPreview]);

  // If navigated to /unorganized?preview=id and target is a web URL, open its tab automatically
  useEffect(() => {
    if (previewResource && previewResource.url && previewResource.type === 'URL') {
      openResourceTab(previewResource);
      setPreview(null);
    }
  }, [previewResource, openResourceTab, setPreview]);

  // Selection toggle helpers
  const toggleSelect = useCallback((id: string, e?: React.MouseEvent) => {
    e?.stopPropagation();
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) {
        next.delete(id);
      } else {
        next.add(id);
      }
      return next;
    });
  }, []);

  const selectAll = useCallback(() => {
    if (selectedIds.size === resources.length) {
      setSelectedIds(new Set());
    } else {
      setSelectedIds(new Set(resources.map((r) => r.id)));
    }
  }, [resources, selectedIds.size]);

  // Batch delete mutation (0ms optimistic)
  const handleBatchDelete = () => {
    if (selectedIds.size === 0) return;
    const ids = Array.from(selectedIds);
    setIsBatchDeleteConfirmOpen(false);
    setSelectedIds(new Set());
    if (previewResource && selectedIds.has(previewResource.id)) {
      setPreview(null);
    }
    deleteOptimistic({
      resourceIds: ids,
    });
  };

  // Batch move execution
  const handleBatchMoveSuccess = async (targetWorkspaceId: string, targetParentNodeId: string | null) => {
    if (selectedIds.size === 0 || !targetWorkspaceId) return;
    try {
      const ids = Array.from(selectedIds);
      await api.batch.move({
        resourceIds: ids,
        folderIds: [],
        target: {
          workspaceId: targetWorkspaceId,
          parentNodeId: targetParentNodeId,
        },
      });
      setSelectedIds(new Set());
      setIsBatchMoveOpen(false);
      if (previewResource && ids.includes(previewResource.id)) {
        setPreview(null);
      }
      queryClient.invalidateQueries({ queryKey: ['resources'] });
      queryClient.invalidateQueries({ queryKey: ['nodes'] });
      queryClient.invalidateQueries({ queryKey: ['node'] });
      queryClient.invalidateQueries({ queryKey: ['workspaces'] });
      toastStore.addToast({
        type: 'success',
        title: `Moved ${ids.length} ${ids.length === 1 ? 'item' : 'items'}`,
        durationMs: 3000,
      });
    } catch (err) {
      console.error('Failed to batch move:', err);
      toastStore.addToast({
        type: 'error',
        title: 'Move failed',
        message: err instanceof Error ? err.message : 'Could not move selected items.',
      });
    }
  };

  // Navigation & Tab Shortcuts (New Tab: Ctrl+T, Close Tab: Ctrl+W, Focus URL: Ctrl+L)
  useEffect(() => {
    const handleNewTab = () => {
      createTab();
    };
    const handleCloseTab = () => {
      if (activeTab?.id) {
        closeTab(activeTab.id);
      } else if (searchParams.preview) {
        setPreview(null);
      }
    };
    const handleFocusOmnibox = () => {
      if (!activeTab?.id) {
        createTab();
      }
    };
    const handleOpenUrlInTab = (e: Event) => {
      const url = (e as CustomEvent<{ url?: string }>).detail?.url;
      if (url) {
        if (searchParams.preview) {
          setPreview(null);
        }
        createTab(url);
      }
    };

    window.addEventListener('mindspace:new-tab', handleNewTab);
    window.addEventListener('mindspace:close-tab', handleCloseTab);
    window.addEventListener('mindspace:focus-omnibox', handleFocusOmnibox);
    window.addEventListener('mindspace:open-url-in-tab', handleOpenUrlInTab);
    return () => {
      window.removeEventListener('mindspace:new-tab', handleNewTab);
      window.removeEventListener('mindspace:close-tab', handleCloseTab);
      window.removeEventListener('mindspace:focus-omnibox', handleFocusOmnibox);
      window.removeEventListener('mindspace:open-url-in-tab', handleOpenUrlInTab);
    };
  }, [createTab, activeTab?.id, closeTab, searchParams.preview, setPreview]);

  return (
    <AppShell
      onSelectResource={handleSelectResource}
      activeResourceId={activeTab?.resourceId || searchParams.preview}
    >
      <ExplorerModalProvider workspaceId="">
        <CanvasViewer
          previewResource={previewResource}
          resources={resources}
          activeTab={activeTab}
          onCloseTab={closeTab}
          onDeselectTab={clearActiveTab}
          onUpdateTab={updateTab}
          onCreateTab={createTab}
          workspaceId=""
          parentFolderName="Unorganized"
          isRightPanelOpen={isRightPanelOpen}
          onToggleRightPanel={toggleRightPanel}
          onClosePreview={handleClosePreview}
          onSelectResource={handleSelectResource}
          onEditResource={(r) => setEditingResource(r)}
          onMoveResource={(r) => setMovingResource(r)}
          onDeleteResource={(r) => setDeletingResource(r)}
          defaultViewChildren={
            <div className="flex h-full w-full flex-col overflow-hidden bg-transparent">
        {/* Top Header / Breadcrumb Bar */}
        <header className="flex h-12 shrink-0 items-center justify-between border-b border-[var(--border-subtle)] px-4 bg-[var(--scrim)] backdrop-blur-[9px]">
          <div className="flex items-center gap-2 text-xs text-[var(--text-muted)]">
            <Link
              to="/"
              className="hover:text-[var(--text-primary)] transition-colors font-medium"
            >
              My Saves
            </Link>
            <ChevronRight className="h-3.5 w-3.5" />
            <div className="flex items-center gap-1.5 font-semibold text-[var(--text-primary)]">
              <Layers className="h-3.5 w-3.5 text-cyan-500" />
              <span>Unorganized</span>
            </div>
            <SyncStatusPill />
          </div>

          <div className="flex items-center gap-2.5">
            {/* View Mode Toggle */}
            <ViewModeToggle
              viewMode={activeView}
              onChange={handleViewChange}
              className="hidden sm:inline-flex"
            />

            {/* Quick Add Menu */}
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setSaveUrlOpen(true)}
                className="flex h-7 items-center gap-1.5 rounded-md border border-[var(--border)] bg-[var(--surface)] px-2 text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--surface-hover)] transition-colors cursor-pointer"
                title="Save Web Link"
              >
                <Link2 className="h-3.5 w-3.5 text-blue-500" />
                <span className="hidden md:inline">Save Link</span>
              </button>
              <button
                type="button"
                onClick={() => setSaveTextOpen(true)}
                className="flex h-7 items-center gap-1.5 rounded-md border border-[var(--border)] bg-[var(--surface)] px-2 text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--surface-hover)] transition-colors cursor-pointer"
                title="Write Note"
              >
                <FileText className="h-3.5 w-3.5 text-amber-500" />
                <span className="hidden md:inline">Note</span>
              </button>
              <button
                type="button"
                onClick={() => setSaveImageOpen(true)}
                className="flex h-7 items-center gap-1.5 rounded-md border border-[var(--border)] bg-[var(--surface)] px-2 text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--surface-hover)] transition-colors cursor-pointer"
                title="Upload Image"
              >
                <ImageIcon className="h-3.5 w-3.5 text-emerald-500" />
                <span className="hidden md:inline">Image</span>
              </button>
              <button
                type="button"
                onClick={() => setSaveFileOpen(true)}
                className="flex h-7 items-center gap-1.5 rounded-md border border-[var(--border)] bg-[var(--surface)] px-2 text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--surface-hover)] transition-colors cursor-pointer"
                title="Upload Document / Files"
              >
                <UploadCloud className="h-3.5 w-3.5 text-rose-500" />
                <span className="hidden md:inline">File</span>
              </button>
            </div>
          </div>
        </header>

        {/* Main Body Area */}
        <div className="flex flex-1 overflow-hidden relative">
          <div className="flex-1 overflow-y-auto p-5 md:p-6">
            <div className="mx-auto max-w-6xl space-y-6">
              {/* Header Title & Triage Overview */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="flex items-center gap-3">
                  <div className="flex h-8 w-8 items-center justify-center rounded-md border border-cyan-500/20 bg-cyan-500/10 text-cyan-500">
                    <Layers className="h-4 w-4" />
                  </div>
                  <div>
                    <h1 className="text-lg font-semibold tracking-tight text-[var(--text-primary)]">
                      Unorganized
                    </h1>
                    <p className="font-mono text-[11px] text-[var(--text-muted)]">
                      {resources.length} {resources.length === 1 ? 'item' : 'items'} awaiting organization · Drag cards directly to workspaces in the sidebar to file them
                    </p>
                  </div>
                </div>

                {resources.length > 0 && (
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={selectAll}
                      className="flex h-7 items-center gap-1.5 rounded-md border border-[var(--border)] bg-[var(--surface)] px-2.5 text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--surface-hover)] transition-colors cursor-pointer"
                    >
                      {selectedIds.size === resources.length ? (
                        <>
                          <CheckSquare className="h-3.5 w-3.5 text-[var(--primary)]" />
                          <span>Deselect All</span>
                        </>
                      ) : (
                        <>
                          <Square className="h-3.5 w-3.5" />
                          <span>Select All</span>
                        </>
                      )}
                    </button>
                  </div>
                )}
              </div>

              <div className="border-t border-[var(--border-subtle)]" />

              {/* Loading State */}
              {isLoadingResources && (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                  {[1, 2, 3, 4, 5, 6].map((i) => (
                    <div
                      key={i}
                      className="h-28 animate-pulse rounded-lg border border-[var(--border)] bg-[var(--surface-subtle)]"
                    />
                  ))}
                </div>
              )}

              {/* Celebratory Inbox Zero Empty State */}
              {!isLoadingResources && resources.length === 0 && (
                <div className="flex flex-col items-center justify-center rounded-lg border border-dashed border-[var(--border)] bg-[var(--surface-subtle)]/40 py-16 px-6 text-center animate-in fade-in duration-200">
                  <div className="flex h-12 w-12 items-center justify-center rounded-md border border-cyan-500/20 bg-cyan-500/10 text-cyan-400">
                    <CheckCircle2 className="h-6 w-6 text-cyan-400" />
                  </div>
                  <h2 className="mt-4 text-sm font-semibold text-[var(--text-primary)]">
                    Inbox Zero · Everything is organized
                  </h2>
                  <p className="mt-1 max-w-sm text-xs text-[var(--text-muted)] leading-relaxed">
                    You've filed all your captures. Any quick notes, links, or documents saved without a workspace will land here for triage.
                  </p>

                  <div className="mt-6 flex flex-wrap items-center justify-center gap-2">
                    <button
                      type="button"
                      onClick={() => setSaveUrlOpen(true)}
                      className="btn-editorial-ghost py-1.5 px-3"
                    >
                      <Link2 className="h-3.5 w-3.5 text-[var(--text-secondary)]" />
                      <span>Save Link</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setSaveTextOpen(true)}
                      className="btn-editorial py-1.5 px-3"
                    >
                      <Plus className="h-3.5 w-3.5" />
                      <span>Write Note</span>
                    </button>
                  </div>
                </div>
              )}

              {/* Resource Cards Container */}
              {!isLoadingResources && resources.length > 0 && (
                <div>
                  {activeView === 'headlines' ? (
                    <div className="w-full divide-y divide-[var(--border-subtle)] border border-[var(--border)] rounded-lg bg-[var(--surface)] overflow-hidden shadow-xs pb-16">
                      {resources.map((res) => {
                        const isSelected = selectedIds.has(res.id);
                        return (
                          <div
                            key={res.id}
                            className={`group flex items-center transition-colors ${
                              isSelected ? 'bg-[var(--primary)]/5' : ''
                            }`}
                          >
                            <div className="pl-2.5 flex items-center shrink-0" onClick={(e) => e.stopPropagation()}>
                              <button
                                type="button"
                                onClick={(e) => toggleSelect(res.id, e)}
                                title={isSelected ? 'Deselect' : 'Select'}
                                className={`flex h-4 w-4 items-center justify-center rounded-badge border transition-colors cursor-pointer ${
                                  isSelected
                                    ? 'border-[var(--primary)] bg-[var(--primary)] text-[var(--on-primary)]'
                                    : 'border-[var(--border)] bg-transparent text-transparent hover:border-[var(--text-muted)]'
                                }`}
                              >
                                {isSelected && <Check className="h-3 w-3 stroke-[3]" />}
                              </button>
                            </div>
                            <div className="flex-1 min-w-0">
                              <ResourceCard
                                resource={res}
                                viewMode="headlines"
                                onClick={() => handleSelectResource(res)}
                                onEdit={(r) => setEditingResource(r)}
                                onMove={(r) => setMovingResource(r)}
                                onDelete={(r) => setDeletingResource(r)}
                              />
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  ) : activeView === 'list' ? (
                    <div className="w-full divide-y divide-[var(--border-subtle)] border border-[var(--border)] rounded-lg bg-[var(--surface)] overflow-hidden shadow-xs pb-16">
                      {resources.map((res) => {
                        const isSelected = selectedIds.has(res.id);
                        return (
                          <div
                            key={res.id}
                            className={`group flex items-center transition-colors ${
                              isSelected ? 'bg-[var(--primary)]/5' : ''
                            }`}
                          >
                            <div className="pl-3 flex items-center shrink-0" onClick={(e) => e.stopPropagation()}>
                              <button
                                type="button"
                                onClick={(e) => toggleSelect(res.id, e)}
                                title={isSelected ? 'Deselect' : 'Select'}
                                className={`flex h-4 w-4 items-center justify-center rounded-badge border transition-colors cursor-pointer ${
                                  isSelected
                                    ? 'border-[var(--primary)] bg-[var(--primary)] text-[var(--on-primary)]'
                                    : 'border-[var(--border)] bg-transparent text-transparent hover:border-[var(--text-muted)]'
                                }`}
                              >
                                {isSelected && <Check className="h-3 w-3 stroke-[3]" />}
                              </button>
                            </div>
                            <div className="flex-1 min-w-0">
                              <ResourceCard
                                resource={res}
                                viewMode="list"
                                onClick={() => handleSelectResource(res)}
                                onEdit={(r) => setEditingResource(r)}
                                onMove={(r) => setMovingResource(r)}
                                onDelete={(r) => setDeletingResource(r)}
                              />
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  ) : (
                    <div className="grid grid-cols-[repeat(auto-fill,minmax(260px,1fr))] gap-3.5 pb-20">
                      {resources.map((res) => {
                        const isSelected = selectedIds.has(res.id);
                        return (
                          <div
                            key={res.id}
                            className={`group relative rounded-card transition-all h-full w-full ${
                              isSelected ? 'ring-1 ring-[var(--primary)]' : ''
                            }`}
                          >
                            <button
                              type="button"
                              onClick={(e) => toggleSelect(res.id, e)}
                              title={isSelected ? 'Deselect' : 'Select'}
                              className={`absolute left-2.5 top-2.5 z-30 flex h-5 w-5 items-center justify-center rounded-badge border transition-all cursor-pointer ${
                                isSelected
                                  ? 'border-[var(--primary)] bg-[var(--primary)] text-[var(--on-primary)]'
                                  : 'border-[var(--border)] bg-[var(--surface)] opacity-0 group-hover:opacity-100 text-[var(--text-muted)] hover:border-[var(--primary)]'
                              }`}
                            >
                              {isSelected ? (
                                <Check className="h-3 w-3 stroke-[3]" />
                              ) : (
                                <Square className="h-3 w-3" />
                              )}
                            </button>

                            <ResourceCard
                              resource={res}
                              viewMode="cards"
                              onClick={() => handleSelectResource(res)}
                              onEdit={(r) => setEditingResource(r)}
                              onMove={(r) => setMovingResource(r)}
                              onDelete={(r) => setDeletingResource(r)}
                            />
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>

          {/* Floating Batch Action Bar */}
          {selectedIds.size > 0 && (
            <div className="reg-plate absolute bottom-5 left-1/2 -translate-x-1/2 z-40 flex w-fit max-w-[calc(100vw-2rem)] items-center gap-2.5 rounded-card border-[length:var(--theme-border-width,1px)] border-[var(--border)] bg-[var(--surface)] px-3 py-2 shadow-elevated animate-in slide-in-from-bottom-3 duration-150">
              <span className="font-mono text-[10.5px] uppercase tracking-[0.06em] text-[var(--text-primary)] flex items-center gap-1.5 pr-2 border-r border-[var(--border)]">
                <span className="flex h-4.5 min-w-4.5 px-1 items-center justify-center bg-[var(--primary)] text-[var(--on-primary)] text-[10px] font-mono font-bold">
                  {selectedIds.size}
                </span>
                <span>Selected</span>
              </span>

              <button
                type="button"
                onClick={() => setIsBatchMoveOpen(true)}
                className="btn-editorial py-1 px-2.5 text-[10.5px]"
              >
                <FolderInput className="h-3.5 w-3.5" />
                <span>Move to Workspace...</span>
              </button>

              <button
                type="button"
                onClick={() => setIsGroupWorkspaceOpen(true)}
                className="btn-editorial-ghost py-1 px-2.5 text-[10.5px]"
              >
                <FolderPlus className="h-3.5 w-3.5 text-[var(--container)]" />
                <span>Group into Workspace</span>
              </button>

              <button
                type="button"
                onClick={() => setIsBatchDeleteConfirmOpen(true)}
                className="flex h-7 items-center gap-1.5 rounded-control border border-[#e86a5e]/30 bg-[#e86a5e]/10 px-2.5 font-mono text-[10.5px] uppercase tracking-[0.06em] font-medium text-[#e86a5e] hover:bg-[#e86a5e]/20 transition-colors cursor-pointer"
              >
                <Trash2 className="h-3.5 w-3.5" />
                <span>Delete</span>
              </button>

              <button
                type="button"
                onClick={() => setSelectedIds(new Set())}
                className="rounded-md p-1 text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--surface-hover)] transition-colors cursor-pointer"
                title="Clear Selection"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          )}
        </div>
      </div>
    }
  />

      {/* Save Resource Dialogs */}
      <SaveUrlDialog
        isOpen={saveUrlOpen}
        onClose={() => setSaveUrlOpen(false)}
        workspaceId=""
      />
      <SaveTextDialog
        isOpen={saveTextOpen}
        onClose={() => setSaveTextOpen(false)}
        workspaceId=""
      />
      <SaveImageDialog
        isOpen={saveImageOpen}
        onClose={() => setSaveImageOpen(false)}
        workspaceId=""
      />
      <SaveFileDialog
        isOpen={saveFileOpen}
        onClose={() => setSaveFileOpen(false)}
        workspaceId=""
      />

      {/* Edit / Delete / Move Single Resource Dialogs */}
      <EditResourceDialog
        resource={editingResource}
        isOpen={!!editingResource}
        onClose={() => setEditingResource(null)}
      />
      <DeleteResourceDialog
        resource={deletingResource}
        isOpen={!!deletingResource}
        onClose={() => setDeletingResource(null)}
      />
      <MoveResourceDialog
        resource={movingResource}
        isOpen={!!movingResource}
        onClose={() => setMovingResource(null)}
      />

      {/* Batch Destination Move Dialog (shared component) */}
      <BatchMoveDialog
        isOpen={isBatchMoveOpen}
        onClose={() => setIsBatchMoveOpen(false)}
        resourceIds={Array.from(selectedIds)}
        folderIds={[]}
        hideUnorganized
        onSuccess={(movedResourceIds) => {
          setSelectedIds((prev) => {
            const next = new Set(prev);
            for (const id of movedResourceIds) next.delete(id);
            return next;
          });
          if (previewResource && movedResourceIds.includes(previewResource.id)) {
            setPreview(null);
          }
          toastStore.addToast({
            type: 'success',
            title: `Moved ${movedResourceIds.length} ${movedResourceIds.length === 1 ? 'item' : 'items'}`,
            durationMs: 3000,
          });
        }}
      />

      {/* Group into New Workspace Dialog */}
      <CreateWorkspaceDialog
        isOpen={isGroupWorkspaceOpen}
        onClose={() => setIsGroupWorkspaceOpen(false)}
        onCreated={async (newWs) => {
          setIsGroupWorkspaceOpen(false);
          await handleBatchMoveSuccess(newWs.id, null);
        }}
      />

      {/* Batch Delete Confirmation Dialog */}
      <Dialog
        isOpen={isBatchDeleteConfirmOpen}
        onClose={() => setIsBatchDeleteConfirmOpen(false)}
        maxWidth="md"
      >
        <DialogHeader
          icon={
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-rose-500/10 text-rose-500">
              <Trash2 className="h-5 w-5" />
            </div>
          }
          title={`Delete ${selectedIds.size} ${selectedIds.size === 1 ? 'Resource' : 'Resources'}?`}
          subtitle="This action will remove the selected items."
          onClose={() => setIsBatchDeleteConfirmOpen(false)}
        />
        <DialogFooter>
          <button
            type="button"
            onClick={() => setIsBatchDeleteConfirmOpen(false)}
            className="rounded-lg border border-[var(--border)] px-3 py-1.5 text-xs font-medium text-[var(--text-secondary)] hover:bg-[var(--surface-hover)]"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={handleBatchDelete}
            className="flex items-center gap-1.5 rounded-lg bg-rose-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-rose-700 transition-colors cursor-pointer"
          >
            <span>Delete Selected</span>
          </button>
        </DialogFooter>
      </Dialog>
      </ExplorerModalProvider>
    </AppShell>
  );
}
