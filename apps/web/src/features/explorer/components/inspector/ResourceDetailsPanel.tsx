import { useState, useMemo } from 'react';
import { extractNotePreviewText } from '../../../notepad/utils/noteDocument';
import {
  X,
  Pencil,
  Image as ImageIcon,
  FileText,
  Globe,
  Calendar,
  Clock,
  Folder,
  Download,
  ExternalLink,
  Copy,
  Check,
  Trash2,
  FolderInput,
} from 'lucide-react';
import { resolveMediaUrl, type ResourceItem } from '../../../../lib/api';
import { formatDateTime } from '../../../../lib/date';
import { useExplorerModals } from '../../context/ExplorerModalContext';
import { ResourceHighlightsTab } from './ResourceHighlightsTab';
import { useAnnotationsByResource, useAnnotationsByUrl } from '../../../annotations';

export interface ResourceDetailsPanelProps {
  resource: ResourceItem;
  parentFolderName?: string;
  onClose: () => void;
  onDelete?: () => void;
}

export function ResourceDetailsPanel({
  resource,
  parentFolderName,
  onClose,
  onDelete,
}: ResourceDetailsPanelProps) {
  const modals = useExplorerModals();
  const [activeTab, setActiveTab] = useState<'details' | 'highlights'>('details');
  const [isCopied, setIsCopied] = useState(false);

  const isTextResource = resource.type === 'TEXT';
  const isImageResource = resource.type === 'IMAGE';
  const isUrlResource = resource.type === 'URL' || Boolean(resource.url);

  const { data: resourceAnns = [] } = useAnnotationsByResource(resource.id);
  const { data: urlAnns = [] } = useAnnotationsByUrl(resource.url);

  const highlightCount = useMemo(() => {
    const ids = new Set<string>();
    for (const a of resourceAnns) ids.add(a.id);
    for (const a of urlAnns) ids.add(a.id);
    return ids.size;
  }, [resourceAnns, urlAnns]);

  const imageUrl = isImageResource ? resolveMediaUrl(resource) : null;

  const isYoutube = !!(
    resource.url && (resource.url.includes('youtube.com') || resource.url.includes('youtu.be'))
  );

  const handleCopyLink = async () => {
    const targetToCopy = imageUrl || resource.url || resource.textContent || window.location.href;
    try {
      await navigator.clipboard.writeText(targetToCopy);
      setIsCopied(true);
      setTimeout(() => setIsCopied(false), 2000);
    } catch {
      // Fallback
    }
  };

  const handleEdit = () => {
    modals.openEditResource(resource);
  };

  const handleMove = () => {
    modals.openMoveResource(resource);
  };

  const handleDelete = () => {
    if (onDelete) {
      onDelete();
    } else {
      modals.openDeleteResource(resource);
    }
  };

  return (
    <aside className="flex h-full w-80 shrink-0 flex-col border-l border-[var(--border)] bg-[var(--surface)] text-[var(--text-primary)] transition-all">
      {/* 1. Header / Tab Bar */}
      <div className="flex h-14 shrink-0 items-center justify-between border-b border-[var(--border)] px-5">
        <div className="flex items-center gap-4">
          <button
            type="button"
            onClick={() => setActiveTab('details')}
            className={`pb-3.5 pt-4 text-xs font-bold transition-colors cursor-pointer border-b-2 ${
              activeTab === 'details'
                ? 'border-[var(--primary)] text-[var(--text-primary)]'
                : 'border-transparent text-[var(--text-muted)] hover:text-[var(--text-primary)]'
            }`}
          >
            Details
          </button>

          {isUrlResource && (
            <button
              type="button"
              onClick={() => setActiveTab('highlights')}
              className={`flex items-center gap-1.5 pb-3.5 pt-4 text-xs font-bold transition-colors cursor-pointer border-b-2 ${
                activeTab === 'highlights'
                  ? 'border-[var(--primary)] text-[var(--text-primary)]'
                  : 'border-transparent text-[var(--text-muted)] hover:text-[var(--text-primary)]'
              }`}
            >
              <span>Highlights</span>
              {highlightCount > 0 && (
                <span className="flex h-4 min-w-4 items-center justify-center rounded-full bg-[var(--primary)]/15 px-1 text-[10px] font-bold text-[var(--primary)]">
                  {highlightCount}
                </span>
              )}
            </button>
          )}
        </div>

        <button
          type="button"
          onClick={onClose}
          title="Close details panel"
          className="flex h-7 w-7 items-center justify-center rounded-lg text-[var(--text-muted)] hover:bg-[var(--surface-hover)] hover:text-[var(--text-primary)] transition-colors cursor-pointer"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {/* 2. Scrollable Details Body or Highlights Tab */}
      {activeTab === 'highlights' && isUrlResource ? (
        <ResourceHighlightsTab resource={resource} />
      ) : (
        <div className="flex-1 overflow-y-auto p-5 space-y-6">
        {/* Resource Title & Type Badge */}
        <div className="space-y-3">
          <div className="flex items-start justify-between gap-2">
            <h2 className="text-base font-bold tracking-tight text-[var(--text-primary)] leading-snug break-words">
              {resource.title}
            </h2>
            <button
              type="button"
              onClick={handleEdit}
              title="Edit title & details"
              className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-[var(--text-muted)] hover:bg-[var(--surface-hover)] hover:text-[var(--text-primary)] transition-colors cursor-pointer"
            >
              <Pencil className="h-3.5 w-3.5" />
            </button>
          </div>

          <div>
            {isImageResource ? (
              <span className="inline-flex items-center gap-1.5 rounded-md bg-emerald-500/10 px-2.5 py-1 text-xs font-semibold text-emerald-600 dark:text-emerald-400">
                <ImageIcon className="h-3.5 w-3.5" />
                <span>Image</span>
              </span>
            ) : isTextResource ? (
              <span className="inline-flex items-center gap-1.5 rounded-md bg-purple-500/10 px-2.5 py-1 text-xs font-semibold text-purple-600 dark:text-purple-400">
                <FileText className="h-3.5 w-3.5" />
                <span>Note</span>
              </span>
            ) : isYoutube ? (
              <span className="inline-flex items-center gap-1.5 rounded-md bg-red-500/10 px-2.5 py-1 text-xs font-semibold text-red-600 dark:text-red-400">
                <Globe className="h-3.5 w-3.5" />
                <span>YouTube Video</span>
              </span>
            ) : (
              <span className="inline-flex items-center gap-1.5 rounded-md bg-blue-500/10 px-2.5 py-1 text-xs font-semibold text-blue-600 dark:text-blue-400">
                <Globe className="h-3.5 w-3.5" />
                <span>Website</span>
              </span>
            )}
          </div>
        </div>

        {/* 3. Description Section */}
        <div className="space-y-2 pt-2 border-t border-[var(--border-subtle)]">
          <div className="flex items-center justify-between">
            <h3 className="text-[11px] font-bold uppercase tracking-wider text-[var(--text-muted)]">
              Description
            </h3>
            <button
              type="button"
              onClick={handleEdit}
              title="Edit description"
              className="text-[var(--text-muted)] hover:text-[var(--text-primary)] transition-colors cursor-pointer"
            >
              <Pencil className="h-3 w-3" />
            </button>
          </div>

          {resource.description ? (
            <p className="text-xs leading-relaxed text-[var(--text-secondary)] whitespace-pre-wrap">
              {resource.description}
            </p>
          ) : isTextResource && resource.textContent ? (
            <p className="text-xs leading-relaxed text-[var(--text-secondary)] line-clamp-3">
              {extractNotePreviewText(resource.textContent, 240)}
            </p>
          ) : (
            <div className="flex items-center justify-between text-xs text-[var(--text-muted)] py-1">
              <span className="italic">No description provided</span>
              <button
                type="button"
                onClick={handleEdit}
                className="font-medium text-[var(--primary)] hover:underline cursor-pointer"
              >
                Add
              </button>
            </div>
          )}
        </div>

        {/* 4. Timestamps Section */}
        <div className="space-y-3 pt-2 border-t border-[var(--border-subtle)]">
          <div className="space-y-2 text-xs text-[var(--text-secondary)]">
            <div className="flex items-center justify-between gap-2">
              <span className="flex items-center gap-2 text-[var(--text-muted)]">
                <Calendar className="h-3.5 w-3.5" />
                <span>Uploaded</span>
              </span>
              <span className="font-medium text-[var(--text-primary)]">
                {formatDateTime(resource.createdAt)}
              </span>
            </div>

            <div className="flex items-center justify-between gap-2">
              <span className="flex items-center gap-2 text-[var(--text-muted)]">
                <Clock className="h-3.5 w-3.5" />
                <span>Last modified</span>
              </span>
              <span className="font-medium text-[var(--text-primary)]">
                {formatDateTime(resource.updatedAt)}
              </span>
            </div>
          </div>
        </div>

        {/* 5. Location Section */}
        <div className="space-y-2 pt-2 border-t border-[var(--border-subtle)]">
          <h3 className="text-[11px] font-bold uppercase tracking-wider text-[var(--text-muted)]">
            Location
          </h3>

          <div className="flex items-center justify-between gap-2 rounded-lg bg-[var(--surface-subtle)] border border-[var(--border-subtle)] p-2.5">
            <div className="flex items-center gap-2 min-w-0">
              <Folder className="h-4 w-4 shrink-0 text-amber-500" />
              <span className="truncate text-xs font-semibold text-[var(--text-primary)]">
                {parentFolderName || 'Workspace Root'}
              </span>
            </div>

            <button
              type="button"
              onClick={handleMove}
              className="flex items-center gap-1 rounded-md px-2 py-1 text-xs font-semibold text-[var(--primary)] hover:bg-[var(--surface-hover)] transition-colors cursor-pointer shrink-0"
            >
              <FolderInput className="h-3 w-3" />
              <span>Move...</span>
            </button>
          </div>
        </div>

        {/* 6. Actions Section */}
        <div className="space-y-1.5 pt-2 border-t border-[var(--border-subtle)]">
          <h3 className="text-[11px] font-bold uppercase tracking-wider text-[var(--text-muted)] mb-2">
            Actions
          </h3>

          {/* Download (for images/files) */}
          {isImageResource && imageUrl && (
            <a
              href={imageUrl}
              download={resource.title || 'image'}
              className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-xs font-semibold text-[var(--text-primary)] hover:bg-[var(--surface-hover)] transition-colors text-left"
            >
              <Download className="h-4 w-4 text-emerald-500" />
              <span>Download</span>
            </a>
          )}

          {/* Open in new tab / Visit link */}
          {(imageUrl || resource.url) && (
            <a
              href={imageUrl || resource.url || '#'}
              target="_blank"
              rel="noopener noreferrer"
              className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-xs font-semibold text-[var(--text-primary)] hover:bg-[var(--surface-hover)] transition-colors text-left"
            >
              <ExternalLink className="h-4 w-4 text-[var(--text-muted)]" />
              <span>Open in new tab</span>
            </a>
          )}

          {/* Copy link */}
          <button
            type="button"
            onClick={handleCopyLink}
            className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-xs font-semibold text-[var(--text-primary)] hover:bg-[var(--surface-hover)] transition-colors cursor-pointer text-left"
          >
            {isCopied ? (
              <Check className="h-4 w-4 text-emerald-500" />
            ) : (
              <Copy className="h-4 w-4 text-[var(--text-muted)]" />
            )}
            <span>{isCopied ? 'Link copied!' : 'Copy link'}</span>
          </button>

          {/* Delete resource */}
          <button
            type="button"
            onClick={handleDelete}
            className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-xs font-semibold text-rose-600 dark:text-rose-400 hover:bg-rose-500/10 transition-colors cursor-pointer text-left"
          >
            <Trash2 className="h-4 w-4 text-rose-500" />
            <span>Delete</span>
          </button>
        </div>
      </div>
      )}
    </aside>
  );
}
