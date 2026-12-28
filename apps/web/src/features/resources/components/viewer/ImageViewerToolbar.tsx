import { useState, useRef, useEffect } from 'react';
import {
  ZoomIn,
  ZoomOut,
  Maximize2,
  Minimize2,
  RotateCw,
  FlipHorizontal,
  Copy,
  Check,
  Info,
  Maximize,
  Minimize,
  Sun,
  Moon,
  Grid,
  Pencil,
} from 'lucide-react';
import type { AutoSaveStatus } from './annotation-types';

export type BackdropMode = 'dark' | 'light' | 'checkerboard';

export interface ImageViewerToolbarProps {
  scale: number;
  onZoomIn: () => void;
  onZoomOut: () => void;
  onSetZoom: (scale: number) => void;
  onResetZoom: () => void;
  onToggleFitActual: () => void;
  onRotateCw: () => void;
  onToggleFlipH: () => void;
  backdropMode: BackdropMode;
  onCycleBackdrop: () => void;
  isMetadataOpen: boolean;
  onToggleMetadata: () => void;
  isLightbox: boolean;
  onToggleLightbox: () => void;
  isOsFullscreen: boolean;
  onToggleOsFullscreen: () => void;
  onCopyImage: () => Promise<boolean>;
  isDrawMode?: boolean;
  onToggleDrawMode?: () => void;
  hasMarkings?: boolean;
  saveStatus?: AutoSaveStatus;
}

export function ImageViewerToolbar({
  scale,
  onZoomIn,
  onZoomOut,
  onSetZoom,
  onResetZoom,
  onToggleFitActual,
  onRotateCw,
  onToggleFlipH,
  backdropMode,
  onCycleBackdrop,
  isMetadataOpen,
  onToggleMetadata,
  isLightbox,
  onToggleLightbox,
  isOsFullscreen,
  onToggleOsFullscreen,
  onCopyImage,
  isDrawMode = false,
  onToggleDrawMode,
  hasMarkings = false,
  saveStatus = 'idle',
}: ImageViewerToolbarProps) {
  const [isCopied, setIsCopied] = useState(false);
  const [isPresetsOpen, setIsPresetsOpen] = useState(false);
  const presetsRef = useRef<HTMLDivElement | null>(null);

  const displayPercent = Number.isFinite(scale) ? Math.round(scale * 100) : 100;

  const handleCopy = async () => {
    const success = await onCopyImage();
    if (success) {
      setIsCopied(true);
      setTimeout(() => setIsCopied(false), 2000);
    }
  };

  // Close presets menu when clicking outside
  useEffect(() => {
    if (!isPresetsOpen) return;
    const handleClickOutside = (e: MouseEvent) => {
      if (presetsRef.current && !presetsRef.current.contains(e.target as Node)) {
        setIsPresetsOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [isPresetsOpen]);

  return (
    <div
      data-interactive="true"
      className="absolute bottom-6 left-1/2 -translate-x-1/2 z-30 flex items-center gap-1 rounded-full border border-white/15 bg-black/75 px-3 py-1.5 text-white/90 shadow-2xl backdrop-blur-md"
    >
      {/* 1. Zoom Out */}
      <button
        type="button"
        onClick={() => onZoomOut()}
        disabled={!Number.isFinite(scale) || scale <= 0.15}
        title="Zoom Out (-)"
        className="flex h-7 w-7 items-center justify-center rounded-full hover:bg-white/20 disabled:opacity-30 transition-colors cursor-pointer"
      >
        <ZoomOut className="h-4 w-4" />
      </button>

      {/* 2. Zoom Percentage & Presets */}
      <div className="relative" ref={presetsRef}>
        <button
          type="button"
          onClick={() => setIsPresetsOpen((prev) => !prev)}
          title="Zoom Presets"
          className="px-2 py-1 font-mono text-xs font-semibold hover:bg-white/20 rounded transition-colors cursor-pointer select-none"
        >
          {displayPercent}%
        </button>

        {isPresetsOpen && (
          <div className="absolute bottom-full mb-2 left-1/2 -translate-x-1/2 w-28 rounded-xl border border-white/15 bg-black/90 p-1 shadow-2xl backdrop-blur-lg flex flex-col gap-0.5 z-40">
            <button
              type="button"
              onClick={() => {
                onResetZoom();
                setIsPresetsOpen(false);
              }}
              className="w-full text-left px-2.5 py-1 text-xs hover:bg-white/20 rounded font-medium transition-colors cursor-pointer"
            >
              Fit to Screen
            </button>
            {[0.25, 0.5, 1.0, 2.0, 4.0].map((preset) => (
              <button
                key={preset}
                type="button"
                onClick={() => {
                  onSetZoom(preset);
                  setIsPresetsOpen(false);
                }}
                className={`w-full text-left px-2.5 py-1 text-xs hover:bg-white/20 rounded font-mono transition-colors cursor-pointer ${
                  Number.isFinite(scale) && Math.abs(scale - preset) < 0.05 ? 'text-emerald-400 font-bold' : 'text-white/80'
                }`}
              >
                {Math.round(preset * 100)}%
              </button>
            ))}
          </div>
        )}
      </div>

      {/* 3. Zoom In */}
      <button
        type="button"
        onClick={() => onZoomIn()}
        disabled={!Number.isFinite(scale) || scale >= 9.5}
        title="Zoom In (+)"
        className="flex h-7 w-7 items-center justify-center rounded-full hover:bg-white/20 disabled:opacity-30 transition-colors cursor-pointer"
      >
        <ZoomIn className="h-4 w-4" />
      </button>

      {/* 4. Fit / Actual Size Toggle */}
      <button
        type="button"
        onClick={onToggleFitActual}
        title={Number.isFinite(scale) && Math.abs(scale - 1) < 0.05 ? 'Fit to Screen (0)' : 'Actual Size 100% (1)'}
        className="flex h-7 w-7 items-center justify-center rounded-full hover:bg-white/20 transition-colors cursor-pointer"
      >
        {Number.isFinite(scale) && Math.abs(scale - 1) < 0.05 ? <Minimize2 className="h-4 w-4" /> : <Maximize2 className="h-4 w-4" />}
      </button>

      <div className="h-4 w-px bg-white/20 mx-1" />

      {/* 5. Rotate 90° CW */}
      <button
        type="button"
        onClick={onRotateCw}
        title="Rotate 90° Clockwise (R)"
        className="flex h-7 w-7 items-center justify-center rounded-full hover:bg-white/20 transition-colors cursor-pointer"
      >
        <RotateCw className="h-4 w-4" />
      </button>

      {/* 6. Flip Horizontal */}
      <button
        type="button"
        onClick={onToggleFlipH}
        title="Flip Horizontally (H)"
        className="flex h-7 w-7 items-center justify-center rounded-full hover:bg-white/20 transition-colors cursor-pointer"
      >
        <FlipHorizontal className="h-4 w-4" />
      </button>

      {/* 7. Contrast Backdrop Toggle */}
      <button
        type="button"
        onClick={onCycleBackdrop}
        title={`Backdrop: ${backdropMode} (Click to toggle Dark / Light / Checkerboard)`}
        className="flex h-7 w-7 items-center justify-center rounded-full hover:bg-white/20 transition-colors cursor-pointer"
      >
        {backdropMode === 'dark' ? (
          <Moon className="h-4 w-4 text-indigo-300" />
        ) : backdropMode === 'light' ? (
          <Sun className="h-4 w-4 text-amber-300" />
        ) : (
          <Grid className="h-4 w-4 text-emerald-300" />
        )}
      </button>

      <div className="h-4 w-px bg-white/20 mx-1" />

      {/* 8. Copy Image Pixels */}
      <button
        type="button"
        onClick={handleCopy}
        title="Copy Image Pixels to Clipboard"
        className={`flex h-7 items-center gap-1.5 px-2.5 rounded-full text-xs font-semibold transition-colors cursor-pointer ${
          isCopied ? 'bg-emerald-500/20 text-emerald-300' : 'hover:bg-white/20 text-white/90'
        }`}
      >
        {isCopied ? <Check className="h-3.5 w-3.5 text-emerald-400" /> : <Copy className="h-3.5 w-3.5" />}
        <span className="text-[11px]">{isCopied ? 'Copied!' : 'Copy'}</span>
      </button>

      {/* 9. Metadata Info Toggle */}
      <button
        type="button"
        onClick={onToggleMetadata}
        title="Image Details & EXIF (I)"
        className={`flex h-7 w-7 items-center justify-center rounded-full transition-colors cursor-pointer ${
          isMetadataOpen ? 'bg-emerald-500/30 text-emerald-300' : 'hover:bg-white/20 text-white/80'
        }`}
      >
        <Info className="h-4 w-4" />
      </button>

      {/* 10. Markup / Draw Mode Toggle */}
      {onToggleDrawMode && (
        <button
          type="button"
          onClick={onToggleDrawMode}
          title={isDrawMode ? 'Exit Draw Mode (D)' : 'Draw & Mark Image (D)'}
          className={`flex h-7 items-center gap-1.5 px-2.5 rounded-full text-xs font-semibold transition-colors cursor-pointer ${
            isDrawMode
              ? 'bg-amber-500/30 text-amber-300'
              : hasMarkings
              ? 'hover:bg-white/20 text-amber-300/90'
              : 'hover:bg-white/20 text-white/80'
          }`}
        >
          <Pencil className="h-3.5 w-3.5" />
          <span className="text-[11px]">{isDrawMode ? 'Drawing' : 'Markup'}</span>
          {saveStatus === 'saving' && (
            <span className="h-1.5 w-1.5 rounded-full bg-amber-400 animate-pulse ml-0.5" title="Saving..." />
          )}
          {saveStatus === 'saved' && (
            <span className="h-1.5 w-1.5 rounded-full bg-emerald-400 ml-0.5" title="Saved" />
          )}
        </button>
      )}

      {/* 10. Lightbox / Window Fullscreen Toggle */}
      <button
        type="button"
        onClick={onToggleLightbox}
        title={isLightbox ? 'Exit Fullscreen (Esc)' : 'Fullscreen (F)'}
        className={`flex h-7 w-7 items-center justify-center rounded-full transition-colors cursor-pointer ${
          isLightbox ? 'bg-white/30 text-white' : 'hover:bg-white/20 text-white/80'
        }`}
      >
        {isLightbox ? <Minimize className="h-4 w-4" /> : <Maximize className="h-4 w-4" />}
      </button>

      {/* 11. Optional OS Fullscreen Monitor Toggle (visible when in Lightbox) */}
      {isLightbox && (
        <button
          type="button"
          onClick={onToggleOsFullscreen}
          title={isOsFullscreen ? 'Exit Monitor Fullscreen (F11)' : 'Full Monitor Display (F11)'}
          className={`flex h-7 w-7 items-center justify-center rounded-full transition-colors cursor-pointer ${
            isOsFullscreen ? 'bg-emerald-500/30 text-emerald-300' : 'hover:bg-white/20 text-white/80'
          }`}
        >
          {isOsFullscreen ? <Minimize2 className="h-4 w-4" /> : <Maximize2 className="h-4 w-4" />}
        </button>
      )}
    </div>
  );
}
