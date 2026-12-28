import { useState } from 'react';
import {
  resolveMediaUrl,
  getFileExtension,
  type ResourceItem,
  api,
} from '../../../../lib/api';
import {
  FileText,
  FileSpreadsheet,
  FileArchive,
  File,
  ExternalLink,
  Download,
  Copy,
  Check,
  Info,
} from 'lucide-react';

export interface BinaryDocCardProps {
  resource: ResourceItem;
  className?: string;
}

function formatBytes(bytes: number): string {
  if (bytes === 0) return '0 B';
  const k = 1024;
  const sizes = ['B', 'KB', 'MB', 'GB'];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return `${parseFloat((bytes / Math.pow(k, i)).toFixed(1))} ${sizes[i]}`;
}

export function BinaryDocCard({ resource, className = '' }: BinaryDocCardProps) {
  const fileUrl = resolveMediaUrl(resource);
  const isDesktop = typeof window !== 'undefined' && Boolean(window.mindSpaceDesktop?.media?.openInSystemApp);
  const [isCopied, setIsCopied] = useState(false);
  const [isOpening, setIsOpening] = useState(false);

  const filename =
    (resource.metadata?.originalFilename as string) || resource.title || 'document';
  const ext = getFileExtension(resource) || 'file';
  const sizeBytes = Number(resource.metadata?.sizeBytes || resource.object?.size || 0);
  const mimeType = (resource.metadata?.mimeType as string) || resource.mimeType || 'application/octet-stream';
  const localPath = resource.metadata?.localPath as string | undefined;

  const handleOpenSystemApp = async () => {
    if (api.resources.openInSystemApp && (resource.objectId || resource.id)) {
      setIsOpening(true);
      const targetId = resource.objectId || resource.id;
      const res = await api.resources.openInSystemApp(targetId);
      setIsOpening(false);
      if (!res.success && res.error) {
        alert(`Could not open file: ${res.error}`);
      }
    }
  };

  const handleCopyLink = async () => {
    if (!fileUrl) return;
    try {
      await navigator.clipboard.writeText(fileUrl);
      setIsCopied(true);
      setTimeout(() => setIsCopied(false), 2000);
    } catch {
      // Ignore
    }
  };

  const getFormatDetails = () => {
    if (['docx', 'doc'].includes(ext)) {
      return {
        name: 'Microsoft Word Document',
        icon: <FileText className="h-10 w-10 text-blue-500" />,
        badgeColor: 'bg-blue-500/10 text-blue-500 border-blue-500/20',
      };
    }
    if (['xlsx', 'xls'].includes(ext)) {
      return {
        name: 'Microsoft Excel Spreadsheet',
        icon: <FileSpreadsheet className="h-10 w-10 text-emerald-500" />,
        badgeColor: 'bg-emerald-500/10 text-emerald-500 border-emerald-500/20',
      };
    }
    if (['pptx', 'ppt'].includes(ext)) {
      return {
        name: 'Microsoft PowerPoint Presentation',
        icon: <FileText className="h-10 w-10 text-amber-500" />,
        badgeColor: 'bg-amber-500/10 text-amber-500 border-amber-500/20',
      };
    }
    if (['zip', 'rar', 'tar', 'gz', '7z'].includes(ext)) {
      return {
        name: 'Compressed Archive',
        icon: <FileArchive className="h-10 w-10 text-purple-500" />,
        badgeColor: 'bg-purple-500/10 text-purple-500 border-purple-500/20',
      };
    }
    return {
      name: `${ext.toUpperCase()} File`,
      icon: <File className="h-10 w-10 text-[var(--primary)]" />,
      badgeColor: 'bg-[var(--primary)]/10 text-[var(--primary)] border-[var(--primary)]/20',
    };
  };

  const format = getFormatDetails();

  return (
    <div className={`flex flex-1 items-center justify-center p-6 md:p-12 overflow-y-auto ${className}`}>
      <div className="w-full max-w-xl rounded-3xl border border-[var(--border)] bg-[var(--surface)] p-8 shadow-xl space-y-8 animate-in fade-in duration-200">
        {/* Top Info Banner */}
        <div className="flex items-start gap-5">
          <div className="flex h-20 w-20 shrink-0 items-center justify-center rounded-2xl bg-[var(--surface-subtle)] border border-[var(--border)] shadow-sm">
            {format.icon}
          </div>

          <div className="min-w-0 flex-1 space-y-1.5">
            <div className="flex items-center gap-2">
              <span className={`px-2.5 py-0.5 font-mono text-[10px] font-bold uppercase rounded-md border ${format.badgeColor}`}>
                {ext}
              </span>
              <span className="text-xs text-[var(--text-muted)]">{format.name}</span>
            </div>

            <h1 className="text-xl font-bold text-[var(--text-primary)] truncate" title={resource.title}>
              {resource.title}
            </h1>

            <p className="text-xs text-[var(--text-muted)] truncate" title={filename}>
              {filename} • {formatBytes(sizeBytes)}
            </p>
          </div>
        </div>

        {/* Primary Action Buttons */}
        <div className="flex flex-col sm:flex-row items-center gap-3">
          {isDesktop && (
            <button
              type="button"
              onClick={handleOpenSystemApp}
              disabled={isOpening}
              className="btn-editorial w-full sm:flex-1 py-3 px-5"
            >
              <ExternalLink className="h-4 w-4" />
              <span>{isOpening ? 'Opening in System App...' : 'Open in System App'}</span>
            </button>
          )}

          {fileUrl && (
            <a
              href={fileUrl}
              download={filename}
              className="btn-editorial-ghost w-full sm:flex-1 bg-[var(--surface-well)] py-3 px-5"
            >
              <Download className="h-4 w-4 text-[var(--primary)]" />
              <span>Download File</span>
            </a>
          )}

          {fileUrl && (
            <button
              type="button"
              onClick={handleCopyLink}
              title="Copy link"
              className="h-11 w-11 shrink-0 flex items-center justify-center rounded-xl border border-[var(--border)] bg-[var(--surface)] text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--surface-hover)] transition-colors cursor-pointer"
            >
              {isCopied ? <Check className="h-4 w-4 text-emerald-500" /> : <Copy className="h-4 w-4" />}
            </button>
          )}
        </div>

        {/* Technical Details Grid */}
        <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)]/40 p-5 space-y-3">
          <div className="flex items-center gap-2 text-xs font-semibold text-[var(--text-secondary)]">
            <Info className="h-3.5 w-3.5" />
            <span>File Attributes</span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
            <div>
              <span className="text-[10px] text-[var(--text-muted)] block">MIME Type</span>
              <span className="font-mono text-[11px] text-[var(--text-primary)] truncate block">{mimeType}</span>
            </div>

            <div>
              <span className="text-[10px] text-[var(--text-muted)] block">File Size</span>
              <span className="font-mono text-[11px] text-[var(--text-primary)]">{formatBytes(sizeBytes)} ({sizeBytes.toLocaleString()} bytes)</span>
            </div>

            {localPath && (
              <div className="sm:col-span-2">
                <span className="text-[10px] text-[var(--text-muted)] block">Local Desktop Path</span>
                <span className="font-mono text-[10px] text-[var(--text-secondary)] truncate block select-all" title={localPath}>
                  {localPath}
                </span>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
