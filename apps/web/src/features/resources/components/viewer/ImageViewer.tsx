import { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import { createPortal } from 'react-dom';
import { resolveMediaUrl, type ResourceItem } from '../../../../lib/api';
import { fetchMedia, resolveImageCrossOrigin } from '../../../../lib/media-fetch';
import { useImageTransform } from './useImageTransform';
import { ImageViewerToolbar, type BackdropMode } from './ImageViewerToolbar';
import { ImageMetadataHUD } from './ImageMetadataHUD';
import { ImageGalleryNav } from './ImageGalleryNav';
import { useImageAnnotation } from './useImageAnnotation';
import { ImageAnnotationOverlay } from './ImageAnnotationOverlay';
import { ImageMarkupToolbar } from './ImageMarkupToolbar';
import { renderAnnotatedImageBlob, downloadBlob } from './renderAnnotatedImage';
import { X, Image as ImageIcon, Download } from 'lucide-react';

export interface ImageViewerProps {
  resource: ResourceItem;
  resources?: ResourceItem[];
  onClose?: () => void;
  onSelectResource?: (resource: ResourceItem) => void;
  className?: string;
}

export function ImageViewer({
  resource,
  resources = [],
  onClose,
  onSelectResource,
  className = '',
}: ImageViewerProps) {
  const [naturalDimensions, setNaturalDimensions] = useState<{ width: number; height: number } | null>(null);
  const [backdropMode, setBackdropMode] = useState<BackdropMode>('dark');
  const [isMetadataOpen, setIsMetadataOpen] = useState(false);
  const [isLightbox, setIsLightbox] = useState(false);
  const [isOsFullscreen, setIsOsFullscreen] = useState(false);
  const [fileSizeBytes, setFileSizeBytes] = useState<number | null>(null);

  const wrapperRef = useRef<HTMLDivElement | null>(null);

  const imageUrl = useMemo(() => resolveMediaUrl(resource), [resource]);

  // Initial annotations from resource metadata
  const initialAnnotations = useMemo(() => {
    let meta = resource.metadata;
    if (typeof meta === 'string') {
      try {
        meta = JSON.parse(meta);
      } catch {
        meta = {};
      }
    }
    const safeMeta = (meta || {}) as Record<string, any>;
    return (safeMeta.annotations as any) || null;
  }, [resource.metadata]);

  const annotation = useImageAnnotation({
    resourceId: resource.id,
    initialData: initialAnnotations,
    naturalDimensions,
  });

  // Sibling image list for gallery navigation
  const imageResources = useMemo(() => {
    return resources.filter((r) => r.type === 'IMAGE' && Boolean(resolveMediaUrl(r)));
  }, [resources]);

  const currentIndex = useMemo(() => {
    return imageResources.findIndex((r) => r.id === resource.id);
  }, [imageResources, resource.id]);

  const transform = useImageTransform({
    minScale: 0.1,
    maxScale: 10,
    initialScale: 1,
    enabled: true,
  });

  // Reset transforms whenever active image changes
  useEffect(() => {
    transform.resetTransform();
    setNaturalDimensions(null);
  }, [resource.id]);

  // Fetch file size if not available in metadata
  useEffect(() => {
    const meta = (resource.metadata || {}) as Record<string, any>;
    const knownSize = meta.sizeBytes ?? meta.fileSize;
    if (knownSize != null) {
      setFileSizeBytes(Number(knownSize));
      return;
    }

    if (!imageUrl) return;

    let isMounted = true;
    fetchMedia(imageUrl, { method: 'HEAD' })
      .then((res) => {
        const len = res.headers.get('content-length');
        if (len && isMounted) {
          setFileSizeBytes(parseInt(len, 10));
        }
      })
      .catch(() => {});

    return () => {
      isMounted = false;
    };
  }, [imageUrl, resource.metadata]);

  // OS Fullscreen Synchronization
  useEffect(() => {
    const handleFsChange = () => {
      setIsOsFullscreen(Boolean(document.fullscreenElement));
    };
    document.addEventListener('fullscreenchange', handleFsChange);
    return () => document.removeEventListener('fullscreenchange', handleFsChange);
  }, []);

  const toggleOsFullscreen = useCallback(async () => {
    try {
      if (!document.fullscreenElement) {
        const target = wrapperRef.current || document.documentElement;
        await target.requestFullscreen();
      } else {
        await document.exitFullscreen();
      }
    } catch (err) {
      console.warn('[ImageViewer] Fullscreen toggle error:', err);
    }
  }, []);

  const toggleLightbox = useCallback(() => {
    setIsLightbox((prev) => {
      const next = !prev;
      if (!next && document.fullscreenElement) {
        document.exitFullscreen().catch(() => {});
      }
      return next;
    });
  }, []);

  const cycleBackdrop = useCallback(() => {
    setBackdropMode((prev) => {
      if (prev === 'dark') return 'light';
      if (prev === 'light') return 'checkerboard';
      return 'dark';
    });
  }, []);

  // Copy Image binary bitmap to system clipboard (includes baked markings if any)
  const handleCopyImageBinary = useCallback(async (): Promise<boolean> => {
    if (!imageUrl) return false;

    let pngBlob: Blob | null = null;
    if (annotation.hasMarkings && naturalDimensions) {
      try {
        pngBlob = await renderAnnotatedImageBlob({
          imageUrl,
          elements: annotation.elements,
          naturalWidth: naturalDimensions.width,
          naturalHeight: naturalDimensions.height,
        });
      } catch (err) {
        console.warn('[ImageViewer] Failed to render annotated image for copy:', err);
      }
    }

    // 1. Desktop Electron Native IPC Bridge
    if (typeof window !== 'undefined' && window.mindSpaceDesktop?.clipboard?.writeImage) {
      try {
        const resBlob = pngBlob
          ? pngBlob
          : await fetchMedia(imageUrl).then((r) => {
              if (!r.ok) throw new Error(`HTTP ${r.status}`);
              return r.blob();
            });
        const buffer = await resBlob.arrayBuffer();
        const success = await window.mindSpaceDesktop.clipboard.writeImage({ buffer });
        if (success) return true;
      } catch (err) {
        console.warn('[ImageViewer] Electron clipboard copy failed:', err);
      }
    }

    // 2. Browser Clipboard API with Canvas PNG Transcoding
    if (typeof window !== 'undefined' && navigator.clipboard && typeof ClipboardItem !== 'undefined') {
      try {
        if (!pngBlob) {
          const res = await fetchMedia(imageUrl);
          if (!res.ok) throw new Error(`HTTP ${res.status}`);
          const blob = await res.blob();

          if (blob.type === 'image/png') {
            pngBlob = blob;
          } else {
            pngBlob = await renderAnnotatedImageBlob({
              imageUrl,
              elements: [],
              naturalWidth: naturalDimensions?.width || 800,
              naturalHeight: naturalDimensions?.height || 600,
            });
          }
        }

        await navigator.clipboard.write([
          new ClipboardItem({
            'image/png': pngBlob,
          }),
        ]);
        return true;
      } catch (err) {
        console.warn('[ImageViewer] Browser clipboard copy failed:', err);
      }
    }

    return false;
  }, [imageUrl, annotation.hasMarkings, annotation.elements, naturalDimensions]);

  // Download Image (with baked markings if any)
  const handleDownloadImage = useCallback(async () => {
    if (!imageUrl) return;
    const baseName = resource.title ? resource.title.replace(/\.[^/.]+$/, '') : 'image';
    const filename = `${baseName}.png`;

    if (annotation.hasMarkings && naturalDimensions) {
      try {
        const blob = await renderAnnotatedImageBlob({
          imageUrl,
          elements: annotation.elements,
          naturalWidth: naturalDimensions.width,
          naturalHeight: naturalDimensions.height,
        });
        downloadBlob(blob, filename);
        return;
      } catch (err) {
        console.warn('[ImageViewer] Render for download failed, downloading original:', err);
      }
    }

    // Standard download fallback
    const a = document.createElement('a');
    a.href = imageUrl;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  }, [imageUrl, resource.title, annotation.hasMarkings, annotation.elements, naturalDimensions]);

  // Gallery Navigation Handler
  const handleGalleryNavigate = useCallback(
    (index: number) => {
      if (index >= 0 && index < imageResources.length && onSelectResource) {
        annotation.flushSave();
        onSelectResource(imageResources[index]);
      }
    },
    [imageResources, onSelectResource, annotation]
  );

  // Keyboard Shortcuts
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      const activeElement = document.activeElement;
      if (
        activeElement &&
        (activeElement.tagName === 'INPUT' ||
          activeElement.tagName === 'TEXTAREA' ||
          activeElement.getAttribute('contenteditable') === 'true')
      ) {
        return;
      }

      if (e.key === 'Escape') {
        if (annotation.isDrawMode) {
          annotation.flushSave();
          annotation.setIsDrawMode(false);
          e.stopPropagation();
          return;
        }
        if (document.fullscreenElement) {
          document.exitFullscreen().catch(() => {});
          e.stopPropagation();
          return;
        }
        if (isLightbox) {
          setIsLightbox(false);
          e.stopPropagation();
          return;
        }
        if (onClose) {
          onClose();
          e.stopPropagation();
          return;
        }
      }

      if (e.key === 'f' || e.key === 'F') {
        if (!e.ctrlKey && !e.metaKey) {
          e.preventDefault();
          toggleLightbox();
          return;
        }
      }

      if (e.key === 'F11') {
        e.preventDefault();
        toggleOsFullscreen();
        return;
      }

      if (e.key === 'i' || e.key === 'I') {
        e.preventDefault();
        setIsMetadataOpen((prev) => !prev);
        return;
      }

      if (e.key === 'r' || e.key === 'R') {
        e.preventDefault();
        transform.rotateCw();
        return;
      }

      if (e.key === 'h' || e.key === 'H') {
        e.preventDefault();
        transform.toggleFlipH();
        return;
      }

      if (e.key === '+' || e.key === '=' || e.code === 'NumpadAdd') {
        e.preventDefault();
        transform.zoomIn();
        return;
      }

      if (e.key === '-' || e.key === '_' || e.code === 'NumpadSubtract') {
        e.preventDefault();
        transform.zoomOut();
        return;
      }

      if (e.key === '0') {
        e.preventDefault();
        transform.resetTransform();
        return;
      }

      if (e.key === '1') {
        e.preventDefault();
        transform.setZoom(1);
        return;
      }

      if (e.key === 'ArrowLeft') {
        if (currentIndex > 0) {
          e.preventDefault();
          handleGalleryNavigate(currentIndex - 1);
        }
        return;
      }

      if (e.key === 'ArrowRight') {
        if (currentIndex < imageResources.length - 1) {
          e.preventDefault();
          handleGalleryNavigate(currentIndex + 1);
        }
        return;
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [
    isLightbox,
    toggleLightbox,
    toggleOsFullscreen,
    onClose,
    currentIndex,
    imageResources.length,
    handleGalleryNavigate,
    transform,
    annotation.isDrawMode,
    annotation.flushSave,
    annotation.setIsDrawMode,
  ]);

  // CSS transform string
  const imageTransformStyle = useMemo(() => {
    const { scale, position, rotation, flipH } = transform;
    const safeScale = Number.isFinite(scale) && scale > 0 ? scale : 1;
    const safeX = Number.isFinite(position?.x) ? position.x : 0;
    const safeY = Number.isFinite(position?.y) ? position.y : 0;
    const safeRot = Number.isFinite(rotation) ? rotation : 0;

    return {
      transform: `translate3d(${safeX}px, ${safeY}px, 0) scale(${safeScale}) rotate(${safeRot}deg) scaleX(${
        flipH ? -1 : 1
      })`,
      transformOrigin: 'center center',
      transition: transform.isDragging ? 'none' : 'transform 120ms ease-out',
    };
  }, [transform]);

  const backdropStyle = useMemo(() => {
    if (backdropMode === 'dark') {
      return { backgroundColor: '#0b0b0b' };
    }
    if (backdropMode === 'light') {
      return { backgroundColor: '#f5f5f3' };
    }
    // High-visibility transparency checkerboard pattern
    return {
      backgroundColor: '#18181b',
      backgroundImage: `
        linear-gradient(45deg, #27272a 25%, transparent 25%),
        linear-gradient(-45deg, #27272a 25%, transparent 25%),
        linear-gradient(45deg, transparent 75%, #27272a 75%),
        linear-gradient(-45deg, transparent 75%, #27272a 75%)
      `,
      backgroundSize: '24px 24px',
      backgroundPosition: '0 0, 0 12px, 12px -12px, -12px 0px',
    };
  }, [backdropMode]);

  const content = (
    <div
      ref={(el) => {
        transform.containerRefCallback(el);
        wrapperRef.current = el;
      }}
      style={backdropStyle}
      onPointerDown={(e) => {
        if (annotation.isDrawMode && !annotation.isSpacePressed && annotation.activeTool !== 'select') return;
        transform.handlePointerDown(e);
      }}
      onPointerMove={transform.handlePointerMove}
      onPointerUp={transform.handlePointerUp}
      onPointerCancel={transform.handlePointerUp}
      onDoubleClick={(e) => {
        const target = e.target as HTMLElement;
        if (target.closest('button, [data-interactive="true"]')) return;
        transform.toggleFitActual();
      }}
      className={`select-none touch-none flex items-center justify-center ${
        transform.isDragging ? 'cursor-grabbing' : 'cursor-grab'
      } ${
        isLightbox
          ? 'fixed inset-0 z-[9999] h-screen w-screen overflow-hidden animate-in fade-in duration-200'
          : `relative h-full w-full rounded-2xl border border-[var(--border)] shadow-sm overflow-hidden ${className}`
      }`}
    >
      {/* Lightbox Header Bar with Title, Download & Exit Button */}
      {isLightbox && (
        <div data-interactive="true" className="absolute top-4 inset-x-4 z-40 flex items-center justify-between pointer-events-none">
          <div className="flex items-center gap-2.5 rounded-full border border-white/15 bg-black/60 px-4 py-2 text-white shadow-xl backdrop-blur-md pointer-events-auto">
            <span className="text-sm font-medium truncate max-w-md">{resource.title}</span>
            {naturalDimensions && (
              <span className="font-mono text-xs text-white/60">
                {naturalDimensions.width} × {naturalDimensions.height}
              </span>
            )}
          </div>
          <div className="flex items-center gap-2 pointer-events-auto">
            <button
              type="button"
              onClick={handleDownloadImage}
              title="Download Image (includes markings)"
              className="flex h-10 w-10 items-center justify-center rounded-full border border-white/20 bg-black/60 text-white shadow-xl backdrop-blur-md hover:bg-black/90 hover:scale-105 active:scale-95 transition-all cursor-pointer"
            >
              <Download className="h-5 w-5" />
            </button>
            <button
              type="button"
              onClick={toggleLightbox}
              title="Exit Fullscreen (Esc)"
              className="flex h-10 w-10 items-center justify-center rounded-full border border-white/20 bg-black/60 text-white shadow-xl backdrop-blur-md hover:bg-black/90 hover:scale-105 active:scale-95 transition-all cursor-pointer"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>
      )}

      {/* Main Image Stage */}
      {imageUrl ? (
        <>
          <img
            src={imageUrl}
            alt={resource.title}
            draggable={false}
            onLoad={(e) => {
              setNaturalDimensions({
                width: e.currentTarget.naturalWidth,
                height: e.currentTarget.naturalHeight,
              });
            }}
            style={imageTransformStyle}
            className="max-h-[82%] max-w-[88%] object-contain pointer-events-none drop-shadow-2xl"
            crossOrigin={
              (resolveImageCrossOrigin(imageUrl) ?? undefined) as
                | 'anonymous'
                | 'use-credentials'
                | undefined
            }
          />

          {/* Non-destructive Vector Annotation Layer */}
          {naturalDimensions && (
            <ImageAnnotationOverlay
              naturalWidth={naturalDimensions.width}
              naturalHeight={naturalDimensions.height}
              elements={annotation.elements}
              selectedElementId={annotation.selectedElementId}
              activeDraft={annotation.activeDraft}
              activeTextDraft={annotation.activeTextDraft}
              isDrawMode={annotation.isDrawMode}
              isSpacePressed={annotation.isSpacePressed}
              activeTool={annotation.activeTool}
              style={imageTransformStyle}
              onCommitText={annotation.commitTextDraft}
              onCancelText={annotation.cancelTextDraft}
              onPointerDown={annotation.handlePointerDown}
              onPointerMove={annotation.handlePointerMove}
              onPointerUp={annotation.handlePointerUp}
            />
          )}
        </>
      ) : (
        <div className="flex flex-col items-center justify-center py-16 text-white/40">
          <ImageIcon className="h-12 w-12 stroke-[1.5] mb-2 opacity-50" />
          <p className="text-xs">Image asset unavailable</p>
        </div>
      )}

      {/* Image Gallery Navigation */}
      <ImageGalleryNav
        images={imageResources}
        currentIndex={currentIndex}
        onNavigate={handleGalleryNavigate}
      />

      {/* Metadata / EXIF HUD */}
      {isMetadataOpen && (
        <ImageMetadataHUD
          resource={resource}
          naturalDimensions={naturalDimensions}
          fileSizeBytes={fileSizeBytes}
          onClose={() => setIsMetadataOpen(false)}
        />
      )}

      {/* Secondary Markup Palette Toolbar (visible in draw mode) */}
      {annotation.isDrawMode && (
        <ImageMarkupToolbar
          activeTool={annotation.activeTool}
          onSelectTool={annotation.setActiveTool}
          color={annotation.color}
          onSelectColor={annotation.setColor}
          strokeWidth={annotation.strokeWidth}
          onSelectStrokeWidth={annotation.setStrokeWidth}
          onUndo={annotation.undo}
          onRedo={annotation.redo}
          onClearAll={annotation.clearAll}
          onSave={annotation.save}
          saveStatus={annotation.saveStatus}
          onDone={() => {
            annotation.flushSave();
            annotation.setIsDrawMode(false);
          }}
        />
      )}

      {/* Floating HUD Toolbar */}
      <ImageViewerToolbar
        scale={transform.scale}
        onZoomIn={transform.zoomIn}
        onZoomOut={transform.zoomOut}
        onSetZoom={transform.setZoom}
        onResetZoom={transform.resetTransform}
        onToggleFitActual={transform.toggleFitActual}
        onRotateCw={transform.rotateCw}
        onToggleFlipH={transform.toggleFlipH}
        backdropMode={backdropMode}
        onCycleBackdrop={cycleBackdrop}
        isMetadataOpen={isMetadataOpen}
        onToggleMetadata={() => setIsMetadataOpen((prev) => !prev)}
        isLightbox={isLightbox}
        onToggleLightbox={toggleLightbox}
        isOsFullscreen={isOsFullscreen}
        onToggleOsFullscreen={toggleOsFullscreen}
        onCopyImage={handleCopyImageBinary}
        isDrawMode={annotation.isDrawMode}
        onToggleDrawMode={() => {
          if (annotation.isDrawMode) {
            annotation.flushSave();
          }
          annotation.setIsDrawMode((prev) => !prev);
        }}
        hasMarkings={annotation.hasMarkings}
        saveStatus={annotation.saveStatus}
      />
    </div>
  );

  // If in Lightbox mode, render through React Portal to document.body
  if (isLightbox && typeof document !== 'undefined') {
    return (
      <>
        {/* Placeholder in document flow */}
        <div className={`h-full w-full rounded-2xl border border-[var(--border)] bg-[var(--surface)]/50 ${className}`} />
        {createPortal(content, document.body)}
      </>
    );
  }

  return content;
}
