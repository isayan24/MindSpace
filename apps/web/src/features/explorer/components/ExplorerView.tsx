import { useState, useCallback, useEffect, useMemo } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { UploadCloud } from 'lucide-react';
import { ContainerIconBox } from './ContainerIcon';
import { api, type NodeItem, type ResourceItem, type WorkspaceItem } from '../../../lib/api';
import { useStoredViewMode } from '../../../lib/view-mode';
import { AppShell } from '../../../components/layout/AppShell';
import { CascadingSidebar, type AncestorItem } from '../../navigation/components/CascadingSidebar';
import { CanvasViewer } from '../../navigation/components/CanvasViewer';
import { useNavigationHistory } from '../../navigation/hooks/useNavigationHistory';
import { useWorkspaceTabs } from '../../browser/hooks/useWorkspaceTabs';
import { uploadQueueStore } from '../../resources';
import { ExplorerModalProvider } from '../context/ExplorerModalContext';
import {
  useExplorerSelection,
  type OrderedSelectionItem,
} from '../stores/useExplorerSelectionStore';
import { BatchActionDock } from './batch/BatchActionDock';
import { BatchMoveDialog } from './batch/BatchMoveDialog';
import { BatchDeleteDialog } from './batch/BatchDeleteDialog';
import { ExplorerToolbar } from './ExplorerToolbar';
import { ExplorerEmptyState } from './ExplorerEmptyState';
import { ExplorerFolderSection } from './ExplorerFolderSection';
import { ExplorerResourceSection } from './ExplorerResourceSection';
import { ContainerDetailsPanel } from './inspector/ContainerDetailsPanel';
import { isExternalFileDrag } from '../utils/dragUtils';

export interface ExplorerViewProps {
  workspaceId: string;
  currentFolderId?: string | null;
  currentFolderName?: string;
  ancestors: AncestorItem[];
  title: string;
  subtitle?: string;
  folders: NodeItem[];
  resources: ResourceItem[];
  previewResourceId?: string;
  currentNode?: NodeItem | null;
  currentWorkspace?: WorkspaceItem | null;
  createdAt?: string;
  updatedAt?: string;
  onPreviewResourceChange: (resourceId: string | null) => void;
  onOpenFolder: (folder: NodeItem) => void;
  breadcrumbs: React.ReactNode;
}

export function ExplorerView({
  workspaceId,
  currentFolderId,
  currentFolderName,
  ancestors,
  title,
  subtitle,
  folders,
  resources,
  previewResourceId,
  currentNode,
  currentWorkspace,
  createdAt,
  updatedAt,
  onPreviewResourceChange,
  onOpenFolder,
  breadcrumbs,
}: ExplorerViewProps) {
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

  const [peekingFolder, setPeekingFolder] = useState<NodeItem | null>(null);
  const [isBrowserActive, setIsBrowserActive] = useState<boolean>(false);

  // Explorer multi-selection store & state
  const {
    selectedResourceIds,
    selectedFolderIds,
    totalCount,
    hasSelection,
    selectAll,
    clearSelection,
  } = useExplorerSelection();

  const [isBatchMoveOpen, setIsBatchMoveOpen] = useState(false);
  const [isBatchDeleteOpen, setIsBatchDeleteOpen] = useState(false);

  // Clear selection on folder / workspace navigation
  useEffect(() => {
    clearSelection();
  }, [workspaceId, currentFolderId, clearSelection]);

  const allOrderedItems: OrderedSelectionItem[] = useMemo(() => {
    const list: OrderedSelectionItem[] = [];
    for (const f of folders) {
      list.push({ id: f.id, type: 'folder' });
    }
    for (const r of resources) {
      list.push({ id: r.id, type: 'resource' });
    }
    return list;
  }, [folders, resources]);

  const folderIds = useMemo(() => folders.map((f) => f.id), [folders]);
  const resourceIds = useMemo(() => resources.map((r) => r.id), [resources]);

  const allSelected =
    totalCount > 0 &&
    selectedFolderIds.size === folderIds.length &&
    selectedResourceIds.size === resourceIds.length;

  const handleSelectAllToggle = useCallback(() => {
    if (allSelected) {
      clearSelection();
    } else {
      selectAll(folderIds, resourceIds);
    }
  }, [allSelected, clearSelection, selectAll, folderIds, resourceIds]);

  // Keyboard shortcuts for batch operations (Cmd+A, Esc, M, Del)
  useEffect(() => {
    const handleBatchKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement;
      if (
        target.tagName === 'INPUT' ||
        target.tagName === 'TEXTAREA' ||
        target.isContentEditable ||
        document.querySelector('[role="dialog"], [aria-modal="true"]')
      ) {
        return;
      }

      // Cmd/Ctrl + A: Select All visible
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'a') {
        e.preventDefault();
        selectAll(folderIds, resourceIds);
        return;
      }

      // Esc: Clear selection
      if (e.key === 'Escape' && hasSelection) {
        e.preventDefault();
        clearSelection();
        return;
      }

      // M: Open Move dialog
      if (e.key.toLowerCase() === 'm' && hasSelection && !e.metaKey && !e.ctrlKey) {
        e.preventDefault();
        setIsBatchMoveOpen(true);
        return;
      }

      // Delete / Backspace: Open Delete dialog
      if ((e.key === 'Delete' || e.key === 'Backspace') && hasSelection && !e.defaultPrevented) {
        e.preventDefault();
        setIsBatchDeleteOpen(true);
        return;
      }
    };

    window.addEventListener('keydown', handleBatchKeyDown);
    return () => window.removeEventListener('keydown', handleBatchKeyDown);
  }, [folderIds, resourceIds, selectAll, clearSelection, hasSelection]);

  // Copy URLs helper
  const canCopyUrls = useMemo(() => {
    return selectedFolderIds.size === 0 && selectedResourceIds.size > 0;
  }, [selectedFolderIds.size, selectedResourceIds.size]);

  const handleCopyUrls = useCallback(() => {
    const urls = resources
      .filter((r) => selectedResourceIds.has(r.id) && (r.url || r.textContent))
      .map((r) => r.url || r.textContent || '');
    if (urls.length > 0) {
      navigator.clipboard.writeText(urls.join('\n'));
    }
  }, [resources, selectedResourceIds]);

  const sampleNames = useMemo(() => {
    const names: string[] = [];
    for (const f of folders) {
      if (selectedFolderIds.has(f.id)) names.push(`Folder: ${f.name}`);
    }
    for (const r of resources) {
      if (selectedResourceIds.has(r.id)) names.push(r.title);
    }
    return names;
  }, [folders, resources, selectedFolderIds, selectedResourceIds]);

  // Persistent right panel toggle state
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
      } catch {
        // Ignore localStorage error
      }
      return next;
    });
  };

  const folderCount = folders.length;
  const resourceCount = resources.length;
  const isCompletelyEmpty = folderCount === 0 && resourceCount === 0;

  const {
    tabs,
    activeTabId,
    activeTab,
    createTab,
    openResourceTab,
    selectTab,
    clearActiveTab,
    closeTab,
    inactivateTab,
    inactivateOtherTabs,
    updateTab,
    reorderTabs,
    promoteTab,
  } = useWorkspaceTabs(workspaceId);

  const queryClient = useQueryClient();

  const { activeResource, activePreviewId, selectResource, clearPreview } = useNavigationHistory({
    containerKey: currentFolderId || `workspace_root_${workspaceId}`,
    resources,
    initialPreviewId: previewResourceId,
    onPreviewChange: (resId) => {
      if (resId) {
        setIsBrowserActive(false);
        clearActiveTab();
      }
      onPreviewResourceChange?.(resId);
    },
  });

  const { data: fetchedResource } = useQuery<ResourceItem>({
    queryKey: ['resource', activePreviewId],
    queryFn: () => api.resources.get(activePreviewId!),
    enabled: Boolean(activePreviewId && !activeResource),
    staleTime: 1000 * 60 * 5,
  });

  const resolvedActiveResource = activeResource || fetchedResource || null;

  const handleSelectTab = useCallback((tabId: string) => {
    clearPreview();
    setPeekingFolder(null);
    setIsBrowserActive(false);
    selectTab(tabId);
  }, [clearPreview, selectTab]);

  const handleOpenFolder = useCallback((folder: NodeItem) => {
    setIsBrowserActive(false);
    clearActiveTab();
    onOpenFolder(folder);
  }, [clearActiveTab, onOpenFolder]);

  const handlePreviewFolder = useCallback((folder: NodeItem) => {
    setIsBrowserActive(false);
    clearActiveTab();
    clearPreview();
    setPeekingFolder(folder);
  }, [clearActiveTab, clearPreview]);

  const handleSelectResource = useCallback((res: ResourceItem) => {
    setIsBrowserActive(false);
    setPeekingFolder(null);

    // If it's a URL web resource, route it through the unified Tab system
    if (res.type === 'URL' && res.url) {
      openResourceTab(res);
      return;
    }

    // Otherwise, preview Text note, Image, or File in Canvas inspector
    queryClient.setQueryData(['resource', res.id], res);
    clearActiveTab();
    selectResource(res.id);
  }, [clearActiveTab, openResourceTab, queryClient, selectResource]);

  const handleClosePreview = useCallback(() => {
    clearPreview();
    setPeekingFolder(null);
    setIsBrowserActive(false);
    clearActiveTab();
  }, [clearPreview, clearActiveTab]);

  const handleCreateTab = useCallback((rawUrl?: unknown) => {
    clearPreview();
    setPeekingFolder(null);
    setIsBrowserActive(false);
    return createTab(typeof rawUrl === 'string' ? rawUrl : undefined);
  }, [clearPreview, createTab]);

  // Navigation & Tab Shortcuts (New Tab: Ctrl+T, Close Tab: Ctrl+W, Focus URL: Ctrl+L)
  useEffect(() => {
    const handleNewTab = () => {
      handleCreateTab();
    };
    const handleCloseTab = () => {
      if (activeTabId) {
        closeTab(activeTabId);
      } else if (activePreviewId) {
        clearPreview();
      }
    };
    const handleFocusOmnibox = () => {
      if (!activeTabId) {
        handleCreateTab();
      }
    };
    const handleOpenUrlInTab = (e: Event) => {
      const url = (e as CustomEvent<{ url?: string }>).detail?.url;
      if (url) {
        handleCreateTab(url);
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
  }, [handleCreateTab, activeTabId, closeTab, activePreviewId, clearPreview]);

  const [isDraggingFiles, setIsDraggingFiles] = useState(false);

  const resetDragOverlay = useCallback(() => {
    setIsDraggingFiles(false);
  }, []);

  const handleDragEnter = (e: React.DragEvent) => {
    if (isExternalFileDrag(e)) {
      e.preventDefault();
      e.stopPropagation();
      setIsDraggingFiles(true);
    }
  };

  const handleDragLeave = (e: React.DragEvent) => {
    if (isExternalFileDrag(e)) {
      e.preventDefault();
      e.stopPropagation();
      if (!e.currentTarget.contains(e.relatedTarget as Node | null)) {
        resetDragOverlay();
      }
    }
  };

  const handleDragOver = (e: React.DragEvent) => {
    if (isExternalFileDrag(e)) {
      e.preventDefault();
      e.stopPropagation();
      e.dataTransfer.dropEffect = 'copy';
      if (!isDraggingFiles) {
        setIsDraggingFiles(true);
      }
    }
  };

  const handleDrop = (e: React.DragEvent) => {
    if (isExternalFileDrag(e)) {
      e.preventDefault();
      e.stopPropagation();
      resetDragOverlay();

      if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
        uploadQueueStore.enqueueFiles(Array.from(e.dataTransfer.files), {
          workspaceId: workspaceId || null,
          parentNodeId: currentFolderId || null,
        });
      }
    }
  };

  // Prevent stuck file-drop overlay if a drag finishes, drops elsewhere, or leaves the window
  useEffect(() => {
    window.addEventListener('dragend', resetDragOverlay);
    window.addEventListener('drop', resetDragOverlay);
    window.addEventListener('blur', resetDragOverlay);
    return () => {
      window.removeEventListener('dragend', resetDragOverlay);
      window.removeEventListener('drop', resetDragOverlay);
      window.removeEventListener('blur', resetDragOverlay);
    };
  }, [resetDragOverlay]);

  return (
    <ExplorerModalProvider
      workspaceId={workspaceId}
      currentFolderId={currentFolderId}
      currentFolderName={currentFolderName || title}
    >
      <AppShell
        currentWorkspaceId={workspaceId}
        currentFolderId={currentFolderId ?? null}
        customSidebar={
          <CascadingSidebar
            workspaceId={workspaceId}
            currentFolderId={currentFolderId ?? null}
            ancestors={ancestors}
            activeTitle={title}
            activeSubtitle={subtitle ?? `${folderCount} ${folderCount === 1 ? 'folder' : 'folders'} · ${resourceCount} ${resourceCount === 1 ? 'resource' : 'resources'}`}
            folders={folders}
            resources={resources}
            activeResourceId={activeTab?.resourceId || activePreviewId}
            tabs={tabs}
            activeTabId={activeTabId}
            onSelectTab={handleSelectTab}
            onCloseTab={closeTab}
            onCreateTab={handleCreateTab}
            onInactivateTab={inactivateTab}
            onInactivateOtherTabs={inactivateOtherTabs}
            onReorderTabs={reorderTabs}
            onPromoteTab={promoteTab}
            onSaveTabToFolder={async (tab) => {
              await promoteTab(tab.id, currentFolderId ?? null);
            }}
            onOpenFolder={handleOpenFolder}
            onPreviewFolder={handlePreviewFolder}
            onSelectResource={handleSelectResource}
          />
        }
      >
        <CanvasViewer
          previewResource={resolvedActiveResource}
          resources={resources}
          previewFolder={peekingFolder}
          activeTab={activeTab}
          onCloseTab={closeTab}
          onDeselectTab={clearActiveTab}
          onUpdateTab={updateTab}
          onCreateTab={handleCreateTab}
          workspaceId={workspaceId}
          currentFolderId={currentFolderId}
          parentFolderName={
            resolvedActiveResource && resolvedActiveResource.parentNodeId !== (currentFolderId ?? null)
              ? undefined
              : (currentFolderName || title)
          }
          isRightPanelOpen={isRightPanelOpen}
          onToggleRightPanel={toggleRightPanel}
          isBrowserActive={isBrowserActive}
          onCloseBrowser={() => setIsBrowserActive(false)}
          onClosePreview={handleClosePreview}
          onOpenFolder={handleOpenFolder}
          onSelectResource={handleSelectResource}
          defaultViewChildren={
            <div
              onDragEnter={handleDragEnter}
              onDragLeave={handleDragLeave}
              onDragOver={handleDragOver}
              onDrop={handleDrop}
              className="relative flex h-full flex-col overflow-hidden"
            >
              <ExplorerToolbar
                breadcrumbs={breadcrumbs}
                activeView={activeView}
                onViewChange={handleViewChange}
                isRightPanelOpen={isRightPanelOpen}
                onToggleRightPanel={toggleRightPanel}
                onOpenBrowser={handleCreateTab}
              />

              <div className="flex flex-1 overflow-hidden">
                {/* Main Content Area */}
                <div
                  className="flex-1 overflow-y-auto p-5 md:p-6"
                  onClick={(e) => {
                    if (hasSelection && e.target === e.currentTarget) {
                      clearSelection();
                    }
                  }}
                >
                  <div className="w-full space-y-6">
                    {/* Header Title & Meta */}
                    <div>
                      <div className="flex items-center gap-3.5">
                        <ContainerIconBox
                          icon={currentFolderId ? currentNode?.icon : currentWorkspace?.icon}
                          color={currentFolderId ? currentNode?.color : currentWorkspace?.color}
                          size="lg"
                        />
                        <div>
                          <h1 className="font-serif text-3xl font-normal leading-none tracking-[-0.01em] text-[var(--text-primary)]">
                            {title}
                          </h1>
                          <p className="mt-1.5 font-mono text-[10.5px] uppercase tracking-[0.12em] text-[var(--text-muted)]">
                            {subtitle ?? `${folderCount} ${folderCount === 1 ? 'folder' : 'folders'} · ${resourceCount} ${resourceCount === 1 ? 'resource' : 'resources'}`}
                          </p>
                        </div>
                      </div>
                    </div>

                    <div className="border-t border-[var(--border-subtle)]" />

                    {isCompletelyEmpty ? (
                      <ExplorerEmptyState
                        title={currentFolderId ? 'This folder is empty' : 'This workspace is empty'}
                        description={
                          currentFolderId
                            ? `Save web links or create sub-folders inside "${title}" to organize your knowledge.`
                            : 'Save web links or create folders inside this workspace to organize your knowledge.'
                        }
                      />
                    ) : (
                      <>
                        <ExplorerFolderSection
                          workspaceId={workspaceId}
                          folders={folders}
                          viewMode={activeView}
                          parentNodeId={currentFolderId ?? null}
                          allOrderedItems={allOrderedItems}
                          onSelectResource={handleSelectResource}
                        />

                        <ExplorerResourceSection
                          workspaceId={workspaceId}
                          resources={resources}
                          viewMode={activeView}
                          parentNodeId={currentFolderId ?? null}
                          allOrderedItems={allOrderedItems}
                          onSelectResource={handleSelectResource}
                        />
                      </>
                    )}
                  </div>
                </div>

                {/* Right Details Sidebar for Folder/Workspace */}
                {isRightPanelOpen && (
                  <ContainerDetailsPanel
                    title={title}
                    type={currentFolderId ? 'container' : 'workspace'}
                    resourceCount={resourceCount}
                    folderCount={folderCount}
                    createdAt={createdAt}
                    updatedAt={updatedAt}
                    currentNode={currentNode}
                    currentWorkspace={currentWorkspace}
                    onClose={toggleRightPanel}
                  />
                )}
              </div>

              {/* Drag and Drop File Upload Overlay */}
              {isDraggingFiles && (
                <div
                  onDragEnter={handleDragEnter}
                  onDragOver={handleDragOver}
                  onDragLeave={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    if (!e.currentTarget.contains(e.relatedTarget as Node | null)) {
                      resetDragOverlay();
                    }
                  }}
                  onDrop={handleDrop}
                  className="absolute inset-0 z-50 flex flex-col items-center justify-center bg-[var(--scrim-modal)] backdrop-blur-xs border border-dashed border-[var(--primary)] rounded-card m-3 animate-in fade-in duration-150"
                >
                  <div className="pointer-events-none flex h-14 w-14 items-center justify-center border border-[var(--primary-border)] bg-[var(--primary-soft)] text-[var(--primary)] mb-3">
                    <UploadCloud className="h-7 w-7" />
                  </div>
                  <p className="pointer-events-none font-serif text-2xl text-[var(--text-primary)]">
                    Drop files here to upload
                  </p>
                  <p className="pointer-events-none font-mono text-[10.5px] uppercase tracking-[0.1em] text-[var(--text-muted)] mt-1.5">
                    Target · {title || 'this location'}
                  </p>
                </div>
              )}

              {/* Floating Batch Action Dock */}
              <BatchActionDock
                totalCount={totalCount}
                selectedResourceCount={selectedResourceIds.size}
                selectedFolderCount={selectedFolderIds.size}
                allSelected={allSelected}
                onSelectAllToggle={handleSelectAllToggle}
                onOpenMove={() => setIsBatchMoveOpen(true)}
                onOpenDelete={() => setIsBatchDeleteOpen(true)}
                canCopyUrls={canCopyUrls}
                onCopyUrls={handleCopyUrls}
                onClearSelection={clearSelection}
              />

              {/* Batch Move Dialog */}
              <BatchMoveDialog
                isOpen={isBatchMoveOpen}
                onClose={() => setIsBatchMoveOpen(false)}
                resourceIds={Array.from(selectedResourceIds)}
                folderIds={Array.from(selectedFolderIds)}
                currentWorkspaceId={workspaceId}
                onSuccess={clearSelection}
              />

              {/* Batch Delete Dialog */}
              <BatchDeleteDialog
                isOpen={isBatchDeleteOpen}
                onClose={() => setIsBatchDeleteOpen(false)}
                resourceIds={Array.from(selectedResourceIds)}
                folderIds={Array.from(selectedFolderIds)}
                sampleNames={sampleNames}
                onSuccess={clearSelection}
              />
            </div>
          }
        />
      </AppShell>
    </ExplorerModalProvider>
  );
}
