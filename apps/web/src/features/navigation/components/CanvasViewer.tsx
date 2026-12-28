import { useState, useEffect } from 'react';
import {
  resolveMediaUrl,
  getFileExtension,
  getResourceDomainOrBadge,
  type ResourceItem,
  type NodeItem,
  api,
} from '../../../lib/api';
import { fetchMedia } from '../../../lib/media-fetch';
import { FolderPreviewCanvas } from './FolderPreviewCanvas';
import { useExplorerModals } from '../../explorer/context/ExplorerModalContext';
import { ResourceDetailsPanel } from '../../explorer/components/inspector/ResourceDetailsPanel';
import { EmbeddedBrowserView } from '../../browser';
import { ImageViewer } from '../../resources/components/viewer/ImageViewer';
import { PdfViewer } from '../../resources/components/viewer/PdfViewer';
import { TextDocViewer } from '../../resources/components/viewer/TextDocViewer';
import { BinaryDocCard } from '../../resources/components/viewer/BinaryDocCard';
import { ViewerSlotContext } from '../../resources/components/viewer/ViewerSlotContext';
import { NoteEditor, extractNotePreviewText } from '../../notepad';
import type { WorkspaceTab } from '../../browser/types';
import {
  Globe,
  Pencil,
  Trash2,
  FolderInput,
  Copy,
  Check,
  X,
  FileText,
  FileCode,
  File,
  Image as ImageIcon,
  Download,
  ExternalLink,
  PanelRight,
} from 'lucide-react';

export interface CanvasViewerProps {
  previewResource: ResourceItem | null;
  resources?: ResourceItem[];
  previewFolder?: NodeItem | null;
  activeTab?: WorkspaceTab | null;
  onCloseTab?: (tabId: string) => void;
  onUpdateTab?: (tabId: string, updates: Partial<WorkspaceTab>) => void;
  onCreateTab?: (url?: string) => void;
  workspaceId: string;
  currentFolderId?: string | null;
  parentFolderName?: string;
  isRightPanelOpen?: boolean;
  onToggleRightPanel?: () => void;
  onClosePreview: () => void;
  onOpenFolder?: (folder: NodeItem) => void;
  onSelectResource?: (resource: ResourceItem) => void;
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
  defaultViewChildren: React.ReactNode;
  isBrowserActive?: boolean;
  browserUrl?: string;
  onCloseBrowser?: () => void;
  onDeselectTab?: () => void;
}

export function CanvasViewer({
  previewResource,
  resources,
  previewFolder,
  activeTab,
  onCloseTab,
  onUpdateTab,
  onCreateTab,
  workspaceId,
  currentFolderId,
  parentFolderName,
  isRightPanelOpen = true,
  onToggleRightPanel,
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
  defaultViewChildren,
  isBrowserActive,
  browserUrl,
  onCloseBrowser,
  onDeselectTab,
}: CanvasViewerProps) {
  const modals = useExplorerModals();
  const [isCopied, setIsCopied] = useState(false);
  const [centerSlotElement, setCenterSlotElement] = useState<HTMLDivElement | null>(null);

  // Keyboard shortcut: Esc closes preview / returns from website tab to workspace canvas
  useEffect(() => {
    if (!previewResource && !previewFolder && !isBrowserActive && !activeTab) return;
    if (previewResource?.type === 'IMAGE') return;

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (typeof document !== 'undefined' && document.fullscreenElement) return;
        if (document.querySelector('[role="dialog"]')) return;
        if (activeTab && onDeselectTab) {
          onDeselectTab();
        } else if (isBrowserActive && onCloseBrowser) {
          onCloseBrowser();
        } else {
          onClosePreview();
        }
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [previewResource, previewFolder, isBrowserActive, activeTab, onDeselectTab, onClosePreview, onCloseBrowser]);

  // Keyboard shortcut: Delete opens the delete confirmation dialog for the open resource
  useEffect(() => {
    const activeLinkedResource = activeTab?.resourceId
      ? resources?.find((r) => r.id === activeTab.resourceId) ||
        (previewResource?.id === activeTab.resourceId ? previewResource : null)
      : null;
    const targetResource = activeTab ? activeLinkedResource : !isBrowserActive ? previewResource : null;
    if (!targetResource) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.defaultPrevented) return;
      if (e.key !== 'Delete' || e.metaKey || e.ctrlKey || e.altKey || e.shiftKey) return;

      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable ||
          Boolean(target.closest('[contenteditable="true"]')))
      ) {
        return;
      }

      if (document.querySelector('.fixed.inset-0.z-50, [role="dialog"], [aria-modal="true"]')) return;

      e.preventDefault();
      if (onDeleteResource) {
        onDeleteResource(targetResource);
      } else {
        modals.openDeleteResource(targetResource);
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [activeTab, resources, previewResource, isBrowserActive, onDeleteResource, modals]);

  // Active Workspace Tab mode
  if (activeTab) {
    const linkedResource = activeTab.resourceId
      ? resources?.find((r) => r.id === activeTab.resourceId) ||
        (previewResource?.id === activeTab.resourceId ? previewResource : null)
      : null;

    return (
      <div className="flex flex-1 flex-col h-full w-full overflow-hidden bg-transparent animate-in fade-in duration-150">
        <EmbeddedBrowserView
          key={activeTab.id}
          targetViewId={activeTab.id}
          resource={linkedResource || undefined}
          initialUrl={activeTab.url || 'https://duckduckgo.com'}
          resourceTitle={activeTab.title}
          onClose={() => onCloseTab?.(activeTab.id)}
          onCloseTab={() => onCloseTab?.(activeTab.id)}
          onEscape={onDeselectTab}
          onNewTab={() => onCreateTab?.()}
          onNewTabWithUrl={(url) => onCreateTab?.(url)}
          onNavigate={(url, title) => {
            onUpdateTab?.(activeTab.id, {
              url,
              ...(title ? { title } : {}),
            });
          }}
          className="h-full w-full"
          defaultWorkspaceId={workspaceId}
          defaultFolderId={currentFolderId}
          onSelectResource={onSelectResource}
          onEditResource={onEditResource}
          onMoveResource={onMoveResource}
          onDeleteResource={onDeleteResource}
          isRightPanelOpen={isRightPanelOpen}
          onToggleRightPanel={onToggleRightPanel}
          rightPanelSlot={
            isRightPanelOpen && linkedResource ? (
              <ResourceDetailsPanel
                resource={linkedResource}
                parentFolderName={parentFolderName}
                onClose={onToggleRightPanel || (() => {})}
                onDelete={() => {
                  if (onDeleteResource) onDeleteResource(linkedResource);
                  else modals.openDeleteResource(linkedResource);
                }}
              />
            ) : undefined
          }
        />
      </div>
    );
  }

  // Browser canvas mode active
  if (isBrowserActive) {
    return (
      <div className="flex flex-1 flex-col h-full w-full overflow-hidden bg-transparent animate-in fade-in duration-150">
        <EmbeddedBrowserView
          key="freeform-canvas-browser"
          initialUrl={browserUrl || 'https://duckduckgo.com'}
          onClose={onCloseBrowser}
          onEscape={onCloseBrowser}
          className="h-full w-full"
          defaultWorkspaceId={workspaceId}
          defaultFolderId={currentFolderId}
          onSelectResource={onSelectResource}
          onNewTab={() => onCreateTab?.()}
          onNewTabWithUrl={(url) => onCreateTab?.(url)}
        />
      </div>
    );
  }

  // If no preview is active, render default folder overview (Grid/List/Document)
  if (!previewResource && !previewFolder && !activeTab) {
    return <div className="flex-1 h-full flex flex-col overflow-hidden">{defaultViewChildren}</div>;
  }

  // -------------------------------------------------------------
  // FOLDER PREVIEW PEEK MODE (Live Subfolders & Resources)
  // -------------------------------------------------------------
  if (previewFolder) {
    return (
      <FolderPreviewCanvas
        folder={previewFolder}
        workspaceId={workspaceId}
        onClosePreview={onClosePreview}
        onOpenFolder={onOpenFolder || (() => {})}
        onSelectResource={onSelectResource || (() => {})}
        onCreateSubFolder={onCreateSubFolder}
        onSaveUrlInFolder={onSaveUrlInFolder}
        onSaveTextInFolder={onSaveTextInFolder}
        onSaveImageInFolder={onSaveImageInFolder}
        onRenameFolder={onRenameFolder}
        onMoveFolder={onMoveFolder}
        onDeleteFolder={onDeleteFolder}
        onEditResource={onEditResource}
        onMoveResource={onMoveResource}
        onDeleteResource={onDeleteResource}
      />
    );
  }

  // -------------------------------------------------------------
  // RESOURCE PREVIEW INSPECTOR (Media, Link, Notes, Image Viewer)
  // -------------------------------------------------------------

  const resource = previewResource!;
  const isTextResource = resource.type === 'TEXT';
  const isImageResource = resource.type === 'IMAGE';
  const isFileResource = resource.type === 'FILE';
  const imageUrl = isImageResource ? resolveMediaUrl(resource) : null;

  const fileExtension = getFileExtension(resource);
  const fileMime = (resource.mimeType || (resource.metadata?.mimeType as string) || '').toLowerCase();
  const isPdf = isFileResource && (fileExtension === 'pdf' || fileMime === 'application/pdf');
  const isTextDoc =
    isFileResource &&
    (['txt', 'md', 'markdown', 'csv', 'json', 'js', 'ts', 'jsx', 'tsx', 'py', 'sh', 'sql', 'html', 'css', 'yaml', 'yml'].includes(fileExtension) ||
      fileMime.startsWith('text/') ||
      fileMime.includes('json') ||
      fileMime.includes('javascript'));

  const domain = getResourceDomainOrBadge(resource);
  const faviconUrl = resource.metadata?.favicon as string | undefined;
  const siteName = isTextResource
    ? 'Note'
    : isImageResource
    ? 'Image Asset'
    : isPdf
    ? 'PDF Document'
    : isTextDoc
    ? `${fileExtension.toUpperCase()} Document`
    : isFileResource
    ? `${fileExtension ? fileExtension.toUpperCase() : 'Binary'} File`
    : ((resource.metadata?.siteName as string | undefined) || domain);

  const isDesktop = typeof window !== 'undefined' && Boolean(window.mindSpaceDesktop?.media?.openInSystemApp);
  const fileUrl = isFileResource ? resolveMediaUrl(resource) : (imageUrl || resource.url);
  const downloadFilename = (resource.metadata?.originalFilename as string) || resource.title || 'file';

  const handleOpenSystemApp = async () => {
    if (api.resources.openInSystemApp && (resource.objectId || resource.id)) {
      const targetId = resource.objectId || resource.id;
      const res = await api.resources.openInSystemApp(targetId);
      if (!res.success && res.error) {
        alert(`Could not open file: ${res.error}`);
      }
    }
  };

  const handleCopy = async () => {
    let textToCopy = '';
    if (isTextResource) {
      textToCopy = resource.textContent ? extractNotePreviewText(resource.textContent, 100000) : '';
    } else if (isTextDoc) {
      if (resource.textContent) {
        textToCopy = resource.textContent;
      } else {
        const fileResolvedUrl = resolveMediaUrl(resource);
        if (fileResolvedUrl) {
          try {
            textToCopy = await fetchMedia(fileResolvedUrl).then((r) => {
              if (!r.ok) {
                throw new Error(`Failed to fetch document (${r.status})`);
              }
              return r.text();
            });
          } catch {
            textToCopy = fileResolvedUrl;
          }
        }
      }
    } else if (isImageResource || isFileResource) {
      textToCopy = imageUrl || resolveMediaUrl(resource) || resource.url || '';
    } else {
      textToCopy = resource.url || '';
    }

    if (!textToCopy) return;
    try {
      await navigator.clipboard.writeText(textToCopy);
      setIsCopied(true);
      setTimeout(() => setIsCopied(false), 2000);
    } catch {
      // Ignore
    }
  };

  const handleEdit = () => {
    if (onEditResource) onEditResource(resource);
    else modals.openEditResource(resource);
  };

  const handleMove = () => {
    if (onMoveResource) onMoveResource(resource);
    else modals.openMoveResource(resource);
  };

  const handleDelete = () => {
    if (onDeleteResource) onDeleteResource(resource);
    else modals.openDeleteResource(resource);
  };

  // -------------------------------------------------------------
  // RESOURCE PREVIEW: URL / WEB RESOURCE (Single Unified Browser View)
  // -------------------------------------------------------------
  if (!isTextResource && !isImageResource && !isFileResource) {
    return (
      <div className="flex flex-1 flex-col h-full w-full overflow-hidden bg-transparent animate-in fade-in duration-150">
        <EmbeddedBrowserView
          key={resource.id}
          targetViewId={`tab_res_${resource.id}`}
          resource={resource}
          initialUrl={resource.url || 'https://duckduckgo.com'}
          resourceTitle={resource.title}
          defaultWorkspaceId={resource.workspaceId || workspaceId}
          defaultFolderId={resource.parentNodeId || currentFolderId}
          parentFolderName={parentFolderName}
          onClose={onClosePreview}
          onEditResource={onEditResource}
          onMoveResource={onMoveResource}
          onDeleteResource={onDeleteResource}
          onSelectResource={onSelectResource}
          onNewTab={() => onCreateTab?.()}
          onNewTabWithUrl={(url) => onCreateTab?.(url)}
          isRightPanelOpen={isRightPanelOpen}
          onToggleRightPanel={onToggleRightPanel}
          rightPanelSlot={
            isRightPanelOpen && (
              <ResourceDetailsPanel
                resource={resource}
                parentFolderName={parentFolderName}
                onClose={onToggleRightPanel || (() => {})}
                onDelete={handleDelete}
              />
            )
          }
        />
      </div>
    );
  }

  return (
    <ViewerSlotContext.Provider value={{ centerSlot: centerSlotElement }}>
      <div className="flex flex-1 flex-col overflow-hidden bg-transparent animate-in fade-in duration-150">
        {/* 1. Unified Single Header Bar (3-Zone Layout) */}
        <header className="flex h-12 shrink-0 items-center justify-between border-b border-[var(--border-subtle)] px-4 sm:px-6 bg-[var(--scrim)] backdrop-blur-[9px] gap-4">
          {/* Left Zone: File Identity & Title */}
          <div className="flex items-center gap-3 min-w-0 max-w-[260px] sm:max-w-xs md:max-w-sm shrink-0">
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[var(--surface-subtle)] border border-[var(--border-subtle)] overflow-hidden">
              {isTextResource ? (
                <FileText className="h-4 w-4 text-purple-500" />
              ) : isImageResource ? (
                <ImageIcon className="h-4 w-4 text-emerald-500" />
              ) : isPdf ? (
                <FileText className="h-4 w-4 text-rose-500" />
              ) : isTextDoc ? (
                <FileCode className="h-4 w-4 text-blue-500" />
              ) : isFileResource ? (
                <File className="h-4 w-4 text-amber-500" />
              ) : faviconUrl ? (
                <img src={faviconUrl} alt="" className="h-4 w-4 object-contain" />
              ) : (
                <Globe className="h-4 w-4 text-[var(--text-muted)]" />
              )}
            </div>

            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-2">
                <span
                  className={`text-[10px] font-bold uppercase tracking-wider ${
                    isTextResource
                      ? 'text-purple-600 dark:text-purple-400'
                      : isImageResource
                      ? 'text-emerald-600 dark:text-emerald-400'
                      : isPdf
                      ? 'text-rose-600 dark:text-rose-400'
                      : isTextDoc
                      ? 'text-blue-600 dark:text-blue-400'
                      : isFileResource
                      ? 'text-amber-600 dark:text-amber-400'
                      : 'text-[var(--primary)]'
                  }`}
                >
                  {isTextResource
                    ? 'Note Preview'
                    : isImageResource
                    ? 'Image Preview'
                    : isPdf
                    ? 'PDF Document'
                    : isTextDoc
                    ? `${fileExtension.toUpperCase()} Document`
                    : isFileResource
                    ? `${fileExtension.toUpperCase()} File`
                    : `${resource.type} Preview`}
                </span>
                {!isTextResource && (
                  <span className="text-[10px] text-[var(--text-muted)] truncate hidden sm:inline">
                    • {siteName}
                  </span>
                )}
              </div>
              <h1 className="truncate text-xs font-bold text-[var(--text-primary)]" title={resource.title}>
                {resource.title}
              </h1>
            </div>
          </div>

          {/* Center Zone: Contextual Viewer Controls Portal Target (PDF zoom/pages, Markdown raw/preview toggle) */}
          <div ref={setCenterSlotElement} className="flex items-center justify-center gap-2 min-w-0 flex-1" />

          {/* Right Zone: Unified Icon Action Group */}
          <div className="flex items-center gap-1.5 shrink-0">
            {/* Copy Action */}
            <button
              type="button"
              onClick={handleCopy}
              title={isCopied ? 'Copied to clipboard' : 'Copy content / link'}
              aria-label="Copy content"
              className="flex h-8 w-8 items-center justify-center rounded-lg border border-[var(--border)] bg-[var(--surface)] text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--surface-hover)] transition-colors cursor-pointer"
            >
              {isCopied ? <Check className="h-3.5 w-3.5 text-emerald-500" /> : <Copy className="h-3.5 w-3.5" />}
            </button>

            {/* Open in System App (Desktop Electron only) */}
            {isFileResource && isDesktop && (
              <button
                type="button"
                onClick={handleOpenSystemApp}
                title="Open with default system application"
                aria-label="Open in System App"
                className="flex h-8 w-8 items-center justify-center rounded-lg border border-[var(--border)] bg-[var(--surface)] text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--surface-hover)] transition-colors cursor-pointer"
              >
                <ExternalLink className="h-3.5 w-3.5" />
              </button>
            )}

            {/* Download File / Image */}
            {fileUrl && (
              <a
                href={fileUrl}
                download={downloadFilename}
                title={`Download ${downloadFilename}`}
                aria-label="Download file"
                className="flex h-8 w-8 items-center justify-center rounded-lg border border-[var(--border)] bg-[var(--surface)] text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--surface-hover)] transition-colors cursor-pointer"
              >
                <Download className="h-3.5 w-3.5" />
              </a>
            )}

            {/* Edit Details */}
            <button
              type="button"
              onClick={handleEdit}
              title={isTextResource ? 'Edit Note' : isImageResource ? 'Edit Image' : 'Edit Details'}
              aria-label="Edit Resource"
              className="flex h-8 w-8 items-center justify-center rounded-lg border border-[var(--border)] bg-[var(--surface)] text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--surface-hover)] transition-colors cursor-pointer"
            >
              <Pencil className="h-3.5 w-3.5" />
            </button>

            {/* Move Resource */}
            <button
              type="button"
              onClick={handleMove}
              title="Move Resource"
              aria-label="Move Resource"
              className="flex h-8 w-8 items-center justify-center rounded-lg border border-[var(--border)] bg-[var(--surface)] text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--surface-hover)] transition-colors cursor-pointer"
            >
              <FolderInput className="h-3.5 w-3.5" />
            </button>

            {/* Delete Resource */}
            <button
              type="button"
              onClick={handleDelete}
              title="Delete Resource"
              aria-label="Delete Resource"
              className="flex h-8 w-8 items-center justify-center rounded-lg border border-[var(--border)] bg-[var(--surface)] text-rose-500 hover:bg-rose-500/10 transition-colors cursor-pointer"
            >
              <Trash2 className="h-3.5 w-3.5" />
            </button>

            <div className="h-4 w-px bg-[var(--border)] mx-1 shrink-0" />

            {/* Right Details Panel Toggle */}
            {onToggleRightPanel && (
              <button
                type="button"
                onClick={onToggleRightPanel}
                title={isRightPanelOpen ? 'Hide details panel' : 'Show details panel'}
                aria-label={isRightPanelOpen ? 'Hide details panel' : 'Show details panel'}
                className={`flex h-8 w-8 items-center justify-center rounded-lg border transition-all cursor-pointer shrink-0 ${
                  isRightPanelOpen
                    ? 'border-[var(--primary)]/30 bg-[var(--primary)]/10 text-[var(--primary)] hover:bg-[var(--primary)]/15'
                    : 'border-[var(--border)] bg-[var(--surface)] text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--surface-hover)]'
                }`}
              >
                <PanelRight className="h-4 w-4" />
              </button>
            )}

            {/* Compact Close Preview Button (Esc) */}
            <button
              type="button"
              onClick={onClosePreview}
              title="Close Preview (Esc)"
              aria-label="Close Preview"
              className="flex h-8 w-8 items-center justify-center rounded-lg border border-[var(--border)] bg-[var(--surface-subtle)] text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--surface-hover)] transition-colors cursor-pointer shrink-0"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </header>

        {/* 2. Content Row: Centered Preview Stage + Contextual Right Panel */}
        <div className="flex flex-1 overflow-hidden">
          {/* Main Preview Canvas Area */}
          <div
            className={`relative flex-1 min-h-0 h-full flex flex-col ${
              isImageResource || isTextResource || (isFileResource && isPdf)
                ? 'p-0 overflow-hidden'
                : 'p-4 md:p-8 overflow-y-auto items-center justify-center'
            }`}
          >
            {/* A. TEXT RESOURCE: Editable Notion/Obsidian-style Notepad */}
            {isTextResource ? (
              <NoteEditor
                key={resource.id}
                resource={resource}
                className="h-full w-full"
              />
            ) : isImageResource ? (
              /* B. IMAGE RESOURCE: Professional Canvas Engine */
              <ImageViewer
                resource={resource}
                resources={resources}
                onClose={onClosePreview}
                onSelectResource={onSelectResource}
                className="h-full w-full"
              />
            ) : isPdf ? (
              /* C. PDF RESOURCE: Modular Canvas Engine */
              <PdfViewer
                resource={resource}
                onClose={onClosePreview}
                className="h-full w-full"
              />
            ) : isTextDoc ? (
              /* D. TEXT / CODE / CSV / MARKDOWN: Reading Stage */
              <TextDocViewer
                resource={resource}
                className="h-full w-full"
              />
            ) : isFileResource ? (
              /* E. PROPRIETARY / BINARY FILE: Rich Document Inspector Card */
              <BinaryDocCard
                resource={resource}
                className="h-full w-full"
              />
            ) : null}
          </div>

          {/* Right Details Sidebar Inspector */}
          {isRightPanelOpen && (
            <ResourceDetailsPanel
              resource={resource}
              parentFolderName={parentFolderName}
              onClose={onToggleRightPanel || (() => {})}
              onDelete={handleDelete}
            />
          )}
        </div>
      </div>
    </ViewerSlotContext.Provider>
  );
}
