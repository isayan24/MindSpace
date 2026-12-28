import {
  useUploadQueue,
  uploadQueueStore,
  type UploadQueueItem,
} from '../../stores/uploadQueueStore';
import {
  ChevronDown,
  ChevronUp,
  X,
  CheckCircle2,
  AlertCircle,
  RotateCw,
  FileText,
  FileCode,
  FileSpreadsheet,
  FileArchive,
  Image as ImageIcon,
  File,
  Loader2,
} from 'lucide-react';

function formatBytes(bytes: number): string {
  if (bytes === 0) return '0 B';
  const k = 1024;
  const sizes = ['B', 'KB', 'MB', 'GB'];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return `${parseFloat((bytes / Math.pow(k, i)).toFixed(1))} ${sizes[i]}`;
}

function getFileIcon(filename: string, mimeType: string) {
  const ext = filename.split('.').pop()?.toLowerCase() || '';

  if (mimeType.startsWith('image/')) {
    return <ImageIcon className="h-4 w-4 text-emerald-500" />;
  }
  if (mimeType === 'application/pdf' || ext === 'pdf') {
    return <FileText className="h-4 w-4 text-rose-500" />;
  }
  if (
    ext === 'xlsx' ||
    ext === 'xls' ||
    ext === 'csv' ||
    mimeType.includes('spreadsheet') ||
    mimeType.includes('excel') ||
    mimeType === 'text/csv'
  ) {
    return <FileSpreadsheet className="h-4 w-4 text-emerald-600" />;
  }
  if (
    ['js', 'ts', 'jsx', 'tsx', 'py', 'json', 'html', 'css', 'sql', 'sh'].includes(ext) ||
    mimeType.includes('json') ||
    mimeType.includes('javascript')
  ) {
    return <FileCode className="h-4 w-4 text-blue-500" />;
  }
  if (['zip', 'tar', 'gz', 'rar', '7z'].includes(ext) || mimeType.includes('zip')) {
    return <FileArchive className="h-4 w-4 text-amber-500" />;
  }
  return <File className="h-4 w-4 text-[var(--text-muted)]" />;
}

export function UploadManagerDrawer() {
  const { items, isMinimized, isOpen } = useUploadQueue();

  if (!isOpen || items.length === 0) {
    return null;
  }

  const uploadingCount = items.filter((i) => i.status === 'uploading' || i.status === 'pending').length;
  const completedCount = items.filter((i) => i.status === 'completed').length;
  const errorCount = items.filter((i) => i.status === 'error').length;
  const totalCount = items.length;

  return (
    <div
      role="region"
      aria-label="File Upload Manager"
      className="fixed bottom-5 right-5 z-50 w-84 sm:w-96 rounded-2xl border border-[var(--border)] bg-[var(--surface)] shadow-2xl transition-all duration-200 overflow-hidden backdrop-blur-md"
    >
      {/* 1. Header Bar */}
      <div className="flex h-12 items-center justify-between px-4 bg-[var(--surface-subtle)] border-b border-[var(--border-subtle)]">
        <div className="flex items-center gap-2 min-w-0">
          {uploadingCount > 0 ? (
            <Loader2 className="h-4 w-4 text-[var(--primary)] animate-spin shrink-0" />
          ) : errorCount > 0 ? (
            <AlertCircle className="h-4 w-4 text-rose-500 shrink-0" />
          ) : (
            <CheckCircle2 className="h-4 w-4 text-emerald-500 shrink-0" />
          )}

          <span className="truncate text-xs font-semibold text-[var(--text-primary)]">
            {uploadingCount > 0
              ? `Uploading ${totalCount - uploadingCount + 1} of ${totalCount}...`
              : errorCount > 0
              ? `${errorCount} upload error${errorCount > 1 ? 's' : ''}`
              : `All ${completedCount} files uploaded`}
          </span>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={() => uploadQueueStore.toggleMinimized()}
            title={isMinimized ? 'Expand' : 'Minimize'}
            aria-label={isMinimized ? 'Expand upload drawer' : 'Minimize upload drawer'}
            className="flex h-7 w-7 items-center justify-center rounded-lg text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--surface-hover)] transition-colors cursor-pointer"
          >
            {isMinimized ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
          </button>
          <button
            type="button"
            onClick={() => uploadQueueStore.close()}
            title="Close"
            aria-label="Close upload drawer"
            className="flex h-7 w-7 items-center justify-center rounded-lg text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--surface-hover)] transition-colors cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* 2. File List (Expandable) */}
      {!isMinimized && (
        <div className="flex flex-col">
          <div className="max-h-72 overflow-y-auto divide-y divide-[var(--border-subtle)] p-1">
            {items.map((item) => (
              <UploadItemRow key={item.id} item={item} />
            ))}
          </div>

          {/* 3. Footer Actions */}
          {completedCount > 0 && (
            <div className="flex items-center justify-between border-t border-[var(--border-subtle)] px-4 py-2 bg-[var(--surface-subtle)]/50">
              <span className="text-[11px] text-[var(--text-muted)]">
                {completedCount} of {totalCount} done
              </span>
              <button
                type="button"
                onClick={() => uploadQueueStore.clearCompleted()}
                className="text-[11px] font-medium text-[var(--primary)] hover:underline cursor-pointer"
              >
                Clear completed
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

function UploadItemRow({ item }: { item: UploadQueueItem }) {
  return (
    <div className="group relative flex flex-col gap-1 p-2.5 rounded-lg hover:bg-[var(--surface-hover)] transition-colors">
      <div className="flex items-center gap-2.5 min-w-0">
        <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-[var(--surface)] border border-[var(--border-subtle)]">
          {getFileIcon(item.filename, item.mimeType)}
        </div>

        <div className="flex-1 min-w-0">
          <p className="truncate text-xs font-medium text-[var(--text-primary)]" title={item.filename}>
            {item.filename}
          </p>
          <div className="flex items-center gap-1.5 text-[10px] text-[var(--text-muted)]">
            <span>{formatBytes(item.sizeBytes)}</span>
            {item.error ? (
              <span className="text-rose-500 font-medium truncate">• {item.error}</span>
            ) : item.status === 'completed' ? (
              <span className="text-emerald-500 font-medium">• Uploaded</span>
            ) : item.status === 'uploading' ? (
              <span>• {item.progress}%</span>
            ) : (
              <span>• Queued</span>
            )}
          </div>
        </div>

        {/* Action button */}
        <div className="flex items-center gap-1 shrink-0">
          {item.status === 'error' && (
            <button
              type="button"
              onClick={() => uploadQueueStore.retry(item.id)}
              title="Retry upload"
              className="flex h-6 w-6 items-center justify-center rounded text-rose-500 hover:bg-rose-500/10 transition-colors cursor-pointer"
            >
              <RotateCw className="h-3.5 w-3.5" />
            </button>
          )}

          {item.status === 'completed' && (
            <CheckCircle2 className="h-4 w-4 text-emerald-500" />
          )}

          {item.status === 'uploading' && (
            <Loader2 className="h-4 w-4 text-[var(--primary)] animate-spin" />
          )}

          <button
            type="button"
            onClick={() => uploadQueueStore.remove(item.id)}
            title="Remove from list"
            className="flex h-6 w-6 items-center justify-center rounded text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--surface-subtle)] transition-colors cursor-pointer opacity-0 group-hover:opacity-100"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {/* Progress Bar for active item */}
      {item.status === 'uploading' && (
        <div className="mt-1 h-1 w-full overflow-hidden rounded-full bg-[var(--surface-subtle)]">
          <div
            className="h-full bg-[var(--primary)] transition-all duration-200"
            style={{ width: `${item.progress}%` }}
          />
        </div>
      )}
    </div>
  );
}
