import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { api, type NodeItem, type ResourceItem } from '../../../lib/api';
import { ContainerCard } from '../../folders';
import { ResourceCard } from '../../resources';
import { useExplorerModals, ListTableHeader } from '../../explorer';
import {
  Folder,
  ArrowRight,
  X,
  LayoutGrid,
  List,
  FileText,
  FolderPlus,
  Link2,
  Sparkles,
  Image as ImageIcon,
} from 'lucide-react';

export interface FolderPreviewCanvasProps {
  folder: NodeItem;
  workspaceId: string;
  onClosePreview: () => void;
  onOpenFolder: (folder: NodeItem) => void;
  onSelectResource: (resource: ResourceItem) => void;
  onCreateSubFolder?: (parentFolder: NodeItem) => void;
  onSaveUrlInFolder?: (parentFolder: NodeItem) => void;
  onSaveTextInFolder?: (parentFolder: NodeItem) => void;
  onSaveImageInFolder?: (parentFolder: NodeItem) => void;
  onRenameFolder?: (folder: NodeItem) => void;
  onMoveFolder?: (folder: NodeItem) => void;
  onDeleteFolder?: (folder: NodeItem) => void;
  onEditResource?: (resource: ResourceItem) => void;
  onMoveResource?: (resource: ResourceItem) => void;
  onDeleteResource?: (resource: ResourceItem) => void;
}

export function FolderPreviewCanvas({
  folder,
  workspaceId,
  onClosePreview,
  onOpenFolder,
  onSelectResource,
  onCreateSubFolder,
  onSaveUrlInFolder,
  onSaveTextInFolder,
  onSaveImageInFolder,
  onRenameFolder,
  onMoveFolder,
  onDeleteFolder,
  onEditResource,
  onMoveResource,
  onDeleteResource,
}: FolderPreviewCanvasProps) {
  const modals = useExplorerModals();
  const [activeView, setActiveView] = useState<'grid' | 'list' | 'document'>('grid');

  // Fetch live detail for the previewed folder (includes children)
  const { data: folderDetail, isLoading: isLoadingFolder } = useQuery({
    queryKey: ['node', folder.id],
    queryFn: () => api.nodes.get(folder.id),
  });

  // Fetch live resources inside the previewed folder
  const { data: resources = [], isLoading: isLoadingResources } = useQuery({
    queryKey: ['resources', workspaceId, folder.id],
    queryFn: () => api.resources.list({ workspaceId, parentNodeId: folder.id }),
  });

  const subfolders = folderDetail?.children || [];
  const folderCount = subfolders.length;
  const resourceCount = resources.length;
  const isLoading = isLoadingFolder || isLoadingResources;
  const isCompletelyEmpty = !isLoading && folderCount === 0 && resourceCount === 0;

  // Handlers with modals fallback
  const handleCreateSubFolder = () => {
    if (onCreateSubFolder) onCreateSubFolder(folder);
    else modals.openCreateFolder(folder);
  };

  const handleSaveTextInFolder = () => {
    if (onSaveTextInFolder) onSaveTextInFolder(folder);
    else modals.openSaveText({ parentFolder: folder });
  };

  const handleSaveUrlInFolder = () => {
    if (onSaveUrlInFolder) onSaveUrlInFolder(folder);
    else modals.openSaveUrl({ parentFolder: folder });
  };

  const handleSaveImageInFolder = () => {
    if (onSaveImageInFolder) onSaveImageInFolder(folder);
    else modals.openSaveImage({ parentFolder: folder });
  };

  const handleRenameFolder = (fld: NodeItem) => {
    if (onRenameFolder) onRenameFolder(fld);
    else modals.openRenameFolder(fld);
  };

  const handleMoveFolder = (fld: NodeItem) => {
    if (onMoveFolder) onMoveFolder(fld);
    else modals.openMoveFolder(fld);
  };

  const handleDeleteFolder = (fld: NodeItem) => {
    if (onDeleteFolder) onDeleteFolder(fld);
    else modals.openDeleteFolder(fld);
  };

  const handleEditResource = (res: ResourceItem) => {
    if (onEditResource) onEditResource(res);
    else modals.openEditResource(res);
  };

  const handleMoveResource = (res: ResourceItem) => {
    if (onMoveResource) onMoveResource(res);
    else modals.openMoveResource(res);
  };

  const handleDeleteResource = (res: ResourceItem) => {
    if (onDeleteResource) onDeleteResource(res);
    else modals.openDeleteResource(res);
  };

  return (
    <div className="flex flex-1 flex-col overflow-hidden bg-transparent animate-in fade-in duration-150">
      {/* 1. Header Bar */}
      <header className="flex h-12 shrink-0 items-center justify-between border-b border-[var(--border-subtle)] px-6 bg-[var(--scrim)] backdrop-blur-[9px]">
        {/* Left: Folder Title & Meta Badge */}
        <div className="flex items-center gap-3 min-w-0">
          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-amber-500/10 text-amber-500">
            <Folder className="h-4 w-4" />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <span className="text-[10px] font-bold uppercase tracking-wider text-[var(--text-muted)]">
                Previewing Folder
              </span>
            </div>
            <div className="flex items-center gap-2">
              <h1 className="text-sm font-bold text-[var(--text-primary)] truncate max-w-xs sm:max-w-md">
                {folder.name}
              </h1>
              <span className="text-xs text-[var(--text-muted)] hidden sm:inline">
                ({folderCount} {folderCount === 1 ? 'folder' : 'folders'} · {resourceCount}{' '}
                {resourceCount === 1 ? 'resource' : 'resources'})
              </span>
            </div>
          </div>
        </div>

        {/* Right: Actions & View Switcher */}
        <div className="flex items-center gap-2">
          {/* Segmented View Switcher */}
          <div className="hidden md:flex items-center rounded-control border border-[var(--border)] bg-transparent overflow-hidden">
            <button
              type="button"
              onClick={() => setActiveView('grid')}
              className={`flex items-center gap-1.5 px-2.5 py-1 font-mono text-[10px] uppercase tracking-[0.08em] transition-colors cursor-pointer ${
                activeView === 'grid'
                  ? 'bg-[var(--text-primary)] text-[var(--background)] font-semibold'
                  : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
              }`}
            >
              <LayoutGrid className="h-3 w-3" />
              <span>Grid</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveView('list')}
              className={`flex items-center gap-1.5 border-l border-[var(--border)] px-2.5 py-1 font-mono text-[10px] uppercase tracking-[0.08em] transition-colors cursor-pointer ${
                activeView === 'list'
                  ? 'bg-[var(--text-primary)] text-[var(--background)] font-semibold'
                  : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
              }`}
            >
              <List className="h-3 w-3" />
              <span>List</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveView('document')}
              className={`flex items-center gap-1.5 border-l border-[var(--border)] px-2.5 py-1 font-mono text-[10px] uppercase tracking-[0.08em] transition-colors cursor-pointer ${
                activeView === 'document'
                  ? 'bg-[var(--text-primary)] text-[var(--background)] font-semibold'
                  : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
              }`}
            >
              <FileText className="h-3 w-3" />
              <span>Doc</span>
            </button>
          </div>

          {/* Quick Create Sub-Folder Action */}
          <button
            type="button"
            onClick={handleCreateSubFolder}
            className="hidden sm:flex h-8 items-center gap-1.5 rounded-control border border-[var(--border)] bg-transparent px-2.5 font-mono text-[10px] uppercase tracking-[0.06em] text-[var(--text-primary)] hover:bg-[var(--surface-hover)] hover:border-[var(--primary)] transition-colors cursor-pointer"
          >
            <FolderPlus className="h-3.5 w-3.5 text-[var(--container)]" />
            <span>New Folder</span>
          </button>

          {/* Quick Save Note in Folder Action */}
          <button
            type="button"
            onClick={handleSaveTextInFolder}
            className="hidden sm:flex h-8 items-center gap-1.5 rounded-control border border-[var(--border)] bg-transparent px-2.5 font-mono text-[10px] uppercase tracking-[0.06em] text-[var(--text-primary)] hover:bg-[var(--surface-hover)] hover:border-[var(--primary)] transition-colors cursor-pointer"
          >
            <FileText className="h-3.5 w-3.5 text-[var(--text-resource)]" />
            <span>New Note</span>
          </button>

          {/* Quick Save Image in Folder Action */}
          <button
            type="button"
            onClick={handleSaveImageInFolder}
            className="hidden sm:flex h-8 items-center gap-1.5 rounded-control border border-[var(--border)] bg-transparent px-2.5 font-mono text-[10px] uppercase tracking-[0.06em] text-[var(--text-primary)] hover:bg-[var(--surface-hover)] hover:border-[var(--primary)] transition-colors cursor-pointer"
          >
            <ImageIcon className="h-3.5 w-3.5 text-[var(--image)]" />
            <span>Upload Image</span>
          </button>

          {/* Quick Save URL in Folder Action */}
          <button
            type="button"
            onClick={handleSaveUrlInFolder}
            className="hidden sm:flex h-8 items-center gap-1.5 rounded-control border border-[var(--border)] bg-transparent px-2.5 font-mono text-[10px] uppercase tracking-[0.06em] text-[var(--text-primary)] hover:bg-[var(--surface-hover)] hover:border-[var(--primary)] transition-colors cursor-pointer"
          >
            <Link2 className="h-3.5 w-3.5 text-[var(--primary)]" />
            <span>Save URL</span>
          </button>

          {/* Primary Drill-down Action */}
          <button
            type="button"
            onClick={() => {
              onClosePreview();
              onOpenFolder(folder);
            }}
            className="btn-editorial h-8 py-0 px-3 text-[10.5px]"
          >
            <span>Open in Sidebar</span>
            <ArrowRight className="h-3.5 w-3.5" />
          </button>

          {/* Close Preview Action */}
          <button
            type="button"
            onClick={onClosePreview}
            title="Close Preview (Esc)"
            className="flex h-8 items-center gap-1.5 rounded-lg border border-[var(--border)] bg-[var(--surface)] px-2.5 text-xs font-medium text-[var(--text-secondary)] hover:bg-[var(--surface-hover)] hover:text-[var(--text-primary)] transition-colors cursor-pointer"
          >
            <X className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Close</span>
          </button>
        </div>
      </header>

      {/* 2. Scrollable Body */}
      <div className="flex-1 overflow-y-auto p-8">
        <div className="mx-auto max-w-5xl space-y-8">
          {/* Loading Skeleton */}
          {isLoading && (
            <div className="space-y-6">
              <div className="h-8 w-48 animate-pulse rounded-lg bg-[var(--surface-subtle)]" />
              <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-4">
                {[1, 2, 3].map((i) => (
                  <div
                    key={i}
                    className="h-28 animate-pulse rounded-xl border border-[var(--border)] bg-[var(--surface-subtle)]"
                  />
                ))}
              </div>
            </div>
          )}

          {!isLoading && (
            <>
              {/* Sub-Folders Section */}
              {subfolders.length > 0 && (
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <h2 className="text-xs font-bold uppercase tracking-wider text-[var(--text-muted)]">
                      Folders ({subfolders.length})
                    </h2>
                  </div>

                  {activeView === 'list' ? (
                    <div className="w-full overflow-x-auto rounded-xl border border-[var(--border)] bg-[var(--surface)] shadow-xs">
                      <div className="min-w-[760px]">
                        <ListTableHeader />
                        <div className="divide-y divide-[var(--border-subtle)]">
                          {subfolders.map((child) => (
                            <ContainerCard
                              key={child.id}
                              node={child}
                              workspaceId={workspaceId}
                              viewMode={activeView}
                              onRename={(c) => handleRenameFolder(c)}
                              onMove={(c) => handleMoveFolder(c)}
                              onDelete={(c) => handleDeleteFolder(c)}
                            />
                          ))}
                        </div>
                      </div>
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3">
                      {subfolders.map((child) => (
                        <ContainerCard
                          key={child.id}
                          node={child}
                          workspaceId={workspaceId}
                          viewMode={activeView}
                          onRename={(c) => handleRenameFolder(c)}
                          onMove={(c) => handleMoveFolder(c)}
                          onDelete={(c) => handleDeleteFolder(c)}
                        />
                      ))}
                    </div>
                  )}
                </div>
              )}

              {/* Saved Resources Section */}
              {resources.length > 0 && (
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <h2 className="text-xs font-bold uppercase tracking-wider text-[var(--text-muted)]">
                      Saved Resources ({resources.length})
                    </h2>
                  </div>

                  {activeView === 'list' ? (
                    <div className="w-full overflow-x-auto rounded-xl border border-[var(--border)] bg-[var(--surface)] shadow-xs">
                      <div className="min-w-[760px]">
                        <ListTableHeader />
                        <div className="divide-y divide-[var(--border-subtle)]">
                          {resources.map((resource) => (
                            <ResourceCard
                              key={resource.id}
                              resource={resource}
                              viewMode={activeView}
                              onClick={(r) => onSelectResource(r)}
                              onEdit={(r) => handleEditResource(r)}
                              onMove={(r) => handleMoveResource(r)}
                              onDelete={(r) => handleDeleteResource(r)}
                            />
                          ))}
                        </div>
                      </div>
                    </div>
                  ) : (
                    <div
                      className={
                        activeView === 'document'
                          ? 'space-y-4'
                          : 'grid grid-cols-[repeat(auto-fill,minmax(260px,1fr))] gap-3.5'
                      }
                    >
                      {resources.map((resource) => (
                        <ResourceCard
                          key={resource.id}
                          resource={resource}
                          viewMode={activeView}
                          onClick={(r) => onSelectResource(r)}
                          onEdit={(r) => handleEditResource(r)}
                          onMove={(r) => handleMoveResource(r)}
                          onDelete={(r) => handleDeleteResource(r)}
                        />
                      ))}
                    </div>
                  )}
                </div>
              )}

              {/* Empty State */}
              {isCompletelyEmpty && (
                <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-[var(--border)] bg-[var(--surface-subtle)] py-16 px-6 text-center">
                  <div className="flex h-12 w-12 items-center justify-center rounded-full bg-[var(--surface)] border border-[var(--border)] text-[var(--text-muted)] shadow-xs">
                    <Sparkles className="h-5 w-5 text-[var(--primary)]" />
                  </div>
                  <h2 className="mt-4 text-sm font-semibold text-[var(--text-primary)]">
                    This folder is empty
                  </h2>
                  <p className="mt-1 max-w-xs text-xs text-[var(--text-muted)]">
                    Save web links or create sub-folders inside &quot;{folder.name}&quot; to organize your knowledge.
                  </p>
                  <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
                    <button
                      type="button"
                      onClick={handleSaveTextInFolder}
                      className="flex h-8 items-center gap-1.5 rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 text-xs font-medium text-[var(--text-primary)] hover:border-purple-500 hover:text-purple-600 transition-colors cursor-pointer"
                    >
                      <FileText className="h-3.5 w-3.5 text-purple-500" />
                      <span>New Note</span>
                    </button>
                    <button
                      type="button"
                      onClick={handleSaveImageInFolder}
                      className="btn-editorial-ghost h-8 py-0 px-3 text-[10.5px]"
                    >
                      <ImageIcon className="h-3.5 w-3.5 text-[var(--image)]" />
                      <span>Upload Image</span>
                    </button>
                    <button
                      type="button"
                      onClick={handleSaveUrlInFolder}
                      className="btn-editorial h-8 py-0 px-3 text-[10.5px]"
                    >
                      <Link2 className="h-3.5 w-3.5" />
                      <span>Save URL</span>
                    </button>
                    <button
                      type="button"
                      onClick={handleCreateSubFolder}
                      className="btn-editorial-ghost h-8 py-0 px-3 text-[10.5px]"
                    >
                      <FolderPlus className="h-3.5 w-3.5 text-[var(--container)]" />
                      <span>New Folder</span>
                    </button>
                  </div>
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
