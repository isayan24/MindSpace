import { type ResourceItem } from '../../../../lib/api';
import { Info, Calendar, FileType, Maximize, HardDrive } from 'lucide-react';

export interface ImageMetadataHUDProps {
  resource: ResourceItem;
  naturalDimensions: { width: number; height: number } | null;
  fileSizeBytes?: number | null;
  onClose?: () => void;
}

function calculateAspectRatio(width: number, height: number): string {
  if (!width || !height) return '';
  const gcd = (a: number, b: number): number => (b === 0 ? a : gcd(b, a % b));
  const divisor = gcd(Math.round(width), Math.round(height));
  const rW = Math.round(width / divisor);
  const rH = Math.round(height / divisor);

  // Common standard ratios approximation
  const ratio = width / height;
  if (Math.abs(ratio - 16 / 9) < 0.05) return '16:9';
  if (Math.abs(ratio - 4 / 3) < 0.05) return '4:3';
  if (Math.abs(ratio - 1) < 0.02) return '1:1';
  if (Math.abs(ratio - 3 / 2) < 0.05) return '3:2';
  if (Math.abs(ratio - 9 / 16) < 0.05) return '9:16';

  if (rW <= 20 && rH <= 20) return `${rW}:${rH}`;
  return `${ratio.toFixed(2)}:1`;
}

function formatBytes(bytes: number): string {
  if (bytes === 0) return '0 B';
  const k = 1024;
  const sizes = ['B', 'KB', 'MB', 'GB'];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return `${parseFloat((bytes / Math.pow(k, i)).toFixed(1))} ${sizes[i]}`;
}

export function ImageMetadataHUD({
  resource,
  naturalDimensions,
  fileSizeBytes,
  onClose,
}: ImageMetadataHUDProps) {
  const metadata = (resource.metadata || {}) as Record<string, any>;
  const mime = resource.mimeType || metadata.mimeType || 'image/*';
  const format = mime.replace(/^image\//, '').toUpperCase();
  const bytes = fileSizeBytes ?? metadata.sizeBytes ?? metadata.fileSize ?? null;

  const createdAt = resource.createdAt
    ? new Date(resource.createdAt).toLocaleDateString(undefined, {
        year: 'numeric',
        month: 'short',
        day: 'numeric',
      })
    : null;

  const aspectRatio = naturalDimensions
    ? calculateAspectRatio(naturalDimensions.width, naturalDimensions.height)
    : null;

  return (
    <div
      data-interactive="true"
      className="absolute top-4 left-4 z-30 w-72 rounded-xl border border-white/10 bg-black/75 p-4 text-xs text-white/90 shadow-2xl backdrop-blur-md animate-in fade-in slide-in-from-top-2 duration-150"
    >
      <div className="flex items-center justify-between pb-3 border-b border-white/10">
        <div className="flex items-center gap-1.5 font-semibold text-white">
          <Info className="h-3.5 w-3.5 text-emerald-400" />
          <span>Image Details</span>
        </div>
        {onClose && (
          <button
            type="button"
            onClick={onClose}
            className="text-white/60 hover:text-white transition-colors cursor-pointer text-[11px]"
          >
            Hide
          </button>
        )}
      </div>

      <div className="mt-3 space-y-2.5">
        <div>
          <span className="text-[10px] uppercase font-bold text-white/40 tracking-wider">Title</span>
          <p className="truncate font-medium text-white/95 mt-0.5" title={resource.title}>
            {resource.title}
          </p>
        </div>

        {naturalDimensions && (
          <div className="flex items-center justify-between">
            <span className="flex items-center gap-1.5 text-white/60">
              <Maximize className="h-3 w-3 text-white/40" />
              Dimensions
            </span>
            <span className="font-mono text-emerald-300">
              {naturalDimensions.width} × {naturalDimensions.height} px
              {aspectRatio ? ` (${aspectRatio})` : ''}
            </span>
          </div>
        )}

        <div className="flex items-center justify-between">
          <span className="flex items-center gap-1.5 text-white/60">
            <FileType className="h-3 w-3 text-white/40" />
            Format
          </span>
          <span className="font-mono px-1.5 py-0.5 rounded bg-white/10 text-[10px] text-white">
            {format}
          </span>
        </div>

        {bytes != null && (
          <div className="flex items-center justify-between">
            <span className="flex items-center gap-1.5 text-white/60">
              <HardDrive className="h-3 w-3 text-white/40" />
              File Size
            </span>
            <span className="font-mono text-white/80">{formatBytes(Number(bytes))}</span>
          </div>
        )}

        {createdAt && (
          <div className="flex items-center justify-between">
            <span className="flex items-center gap-1.5 text-white/60">
              <Calendar className="h-3 w-3 text-white/40" />
              Saved
            </span>
            <span className="text-white/70">{createdAt}</span>
          </div>
        )}

        {resource.domain && (
          <div className="pt-2 border-t border-white/10 flex items-center justify-between text-[11px]">
            <span className="text-white/40">Source</span>
            <span className="truncate max-w-[140px] text-white/70" title={resource.domain}>
              {resource.domain}
            </span>
          </div>
        )}
      </div>
    </div>
  );
}
