import '../../../../lib/polyfills';
import { useState, useEffect, useRef, useCallback } from 'react';
import * as pdfjsLib from 'pdfjs-dist/legacy/build/pdf.mjs';
import pdfWorkerUrl from 'pdfjs-dist/legacy/build/pdf.worker.min.mjs?url';
import { resolveMediaUrl, type ResourceItem, api } from '../../../../lib/api';
import { fetchMedia } from '../../../../lib/media-fetch';
import { ViewerCenterPortal } from './ViewerSlotContext';
import {
  ZoomIn,
  ZoomOut,
  ChevronLeft,
  ChevronRight,
  Download,
  ExternalLink,
  Loader2,
  AlertCircle,
} from 'lucide-react';

// Configure pdfjs worker locally via Vite asset pipeline (100% offline support)
if (typeof window !== 'undefined' && !pdfjsLib.GlobalWorkerOptions.workerSrc) {
  pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;
}

export interface PdfViewerProps {
  resource: ResourceItem;
  onClose?: () => void;
  className?: string;
}

export function PdfViewer({ resource, className = '' }: PdfViewerProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const pdfUrl = resolveMediaUrl(resource);

  const [pdfDoc, setPdfDoc] = useState<pdfjsLib.PDFDocumentProxy | null>(null);
  const [numPages, setNumPages] = useState<number>(0);
  const [currentPage, setCurrentPage] = useState<number>(1);
  const [zoom, setZoom] = useState<number>(1.0);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const isDesktop = typeof window !== 'undefined' && Boolean(window.mindSpaceDesktop?.media?.openInSystemApp);

  const handleOpenSystemApp = async () => {
    if (api.resources.openInSystemApp && (resource.objectId || resource.id)) {
      const targetId = resource.objectId || resource.id;
      const res = await api.resources.openInSystemApp(targetId);
      if (!res.success && res.error) {
        alert(`Could not open file: ${res.error}`);
      }
    }
  };

  // Load PDF Document
  useEffect(() => {
    setPdfDoc(null);
    setNumPages(0);
    setCurrentPage(1);

    if (!pdfUrl) {
      setErrorMessage('No valid file URL available for this document.');
      setIsLoading(false);
      return;
    }

    let active = true;
    const abortController = new AbortController();
    let loadingTask: pdfjsLib.PDFDocumentLoadingTask | null = null;
    setIsLoading(true);
    setErrorMessage(null);

    fetchMedia(pdfUrl, { signal: abortController.signal })
      .then(async (res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}: ${res.statusText}`);
        return res.arrayBuffer();
      })
      .then((arrayBuffer) => {
        if (!active) return;
        loadingTask = pdfjsLib.getDocument({
          data: new Uint8Array(arrayBuffer),
        });
        return loadingTask.promise;
      })
      .then((doc) => {
        if (!doc || !active) return;
        setPdfDoc(doc);
        setNumPages(doc.numPages);
        setCurrentPage(1);
        setIsLoading(false);
      })
      .catch((err) => {
        if (!active || err?.name === 'AbortError') return;
        console.error('[PdfViewer] Failed to load PDF document:', err);
        setErrorMessage(err.message || 'Failed to render PDF document.');
        setIsLoading(false);
      });

    return () => {
      active = false;
      abortController.abort();
      // In pdfjs-dist v6, destroying loadingTask cleans up the underlying PDFDocumentProxy
      if (loadingTask) {
        loadingTask.destroy().catch(() => {});
      }
    };
  }, [pdfUrl]);

  const handlePageInView = useCallback((pageNumber: number) => {
    setCurrentPage(pageNumber);
  }, []);

  const handleZoomIn = () => setZoom((z) => Math.min(3.0, parseFloat((z + 0.25).toFixed(2))));
  const handleZoomOut = () => setZoom((z) => Math.max(0.5, parseFloat((z - 0.25).toFixed(2))));
  const handleResetZoom = () => setZoom(1.0);

  const handleNextPage = () => {
    if (currentPage < numPages) {
      const nextPage = currentPage + 1;
      setCurrentPage(nextPage);
      scrollToPage(nextPage);
    }
  };

  const handlePrevPage = () => {
    if (currentPage > 1) {
      const prevPage = currentPage - 1;
      setCurrentPage(prevPage);
      scrollToPage(prevPage);
    }
  };

  const scrollToPage = (pageNumber: number) => {
    const pageEl = containerRef.current?.querySelector(`[data-page-number="${pageNumber}"]`);
    if (pageEl) {
      pageEl.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  return (
    <div className={`relative flex flex-col h-full w-full overflow-hidden bg-transparent select-none ${className}`}>
      {/* 1. Hoist PDF Controls Directly to Canvas Viewer Topbar */}
      <ViewerCenterPortal>
        <div className="flex items-center gap-2 animate-in fade-in duration-150">
          {/* Page Navigation */}
          <div className="flex items-center gap-1 rounded-lg border border-[var(--border)] bg-[var(--surface-subtle)] p-0.5">
            <button
              type="button"
              onClick={handlePrevPage}
              disabled={currentPage <= 1 || isLoading}
              title="Previous Page (Left Arrow)"
              className="flex h-7 w-7 items-center justify-center rounded-md text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--surface)] disabled:opacity-30 disabled:cursor-not-allowed cursor-pointer transition-colors"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>

            <span className="text-xs font-medium px-1.5 tabular-nums text-[var(--text-muted)] select-none">
              Page <span className="font-semibold text-[var(--text-primary)]">{currentPage}</span> of{' '}
              <span>{numPages || 1}</span>
            </span>

            <button
              type="button"
              onClick={handleNextPage}
              disabled={currentPage >= numPages || isLoading}
              title="Next Page (Right Arrow)"
              className="flex h-7 w-7 items-center justify-center rounded-md text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--surface)] disabled:opacity-30 disabled:cursor-not-allowed cursor-pointer transition-colors"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>

          <div className="h-3.5 w-px bg-[var(--border)] mx-0.5 hidden sm:block" />

          {/* Zoom Controls */}
          <div className="flex items-center gap-1 rounded-lg border border-[var(--border)] bg-[var(--surface-subtle)] p-0.5">
            <button
              type="button"
              onClick={handleZoomOut}
              disabled={zoom <= 0.5 || isLoading}
              title="Zoom Out (-)"
              className="flex h-7 w-7 items-center justify-center rounded-md text-[var(--text-secondary)] hover:bg-[var(--surface)] hover:text-[var(--text-primary)] disabled:opacity-30 disabled:cursor-not-allowed cursor-pointer transition-colors"
            >
              <ZoomOut className="h-3.5 w-3.5" />
            </button>

            <button
              type="button"
              onClick={handleResetZoom}
              title="Reset Zoom to 100%"
              className="h-7 px-2 font-mono text-[11px] font-semibold rounded-md text-[var(--text-primary)] hover:bg-[var(--surface)] cursor-pointer transition-colors"
            >
              {Math.round(zoom * 100)}%
            </button>

            <button
              type="button"
              onClick={handleZoomIn}
              disabled={zoom >= 3.0 || isLoading}
              title="Zoom In (+)"
              className="flex h-7 w-7 items-center justify-center rounded-md text-[var(--text-secondary)] hover:bg-[var(--surface)] hover:text-[var(--text-primary)] disabled:opacity-30 disabled:cursor-not-allowed cursor-pointer transition-colors"
            >
              <ZoomIn className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      </ViewerCenterPortal>

      {/* 2. PDF Pages Container (Full Height, No Double Topbar) */}
      <div
        ref={containerRef}
        className="flex-1 overflow-y-auto p-4 sm:p-8 flex flex-col items-center gap-6 bg-[var(--surface-subtle)]/40"
      >
        {isLoading && (
          <div className="flex flex-col items-center justify-center h-64 gap-3 text-[var(--text-muted)] animate-in fade-in">
            <Loader2 className="h-8 w-8 animate-spin text-[var(--primary)]" />
            <p className="text-xs font-medium">Rendering PDF document...</p>
          </div>
        )}

        {errorMessage && (
          <div className="flex flex-col items-center justify-center h-64 max-w-md text-center gap-4 p-6 rounded-2xl border border-[var(--border)] bg-[var(--surface)] shadow-sm">
            <AlertCircle className="h-10 w-10 text-rose-500" />
            <div className="space-y-1">
              <h3 className="text-sm font-semibold text-[var(--text-primary)]">Unable to render PDF</h3>
              <p className="text-xs text-[var(--text-muted)]">{errorMessage}</p>
            </div>

            <div className="flex items-center gap-2">
              {isDesktop && (
                <button
                  type="button"
                  onClick={handleOpenSystemApp}
                  className="btn-editorial py-2 px-4"
                >
                  <ExternalLink className="h-3.5 w-3.5" />
                  <span>Open in System Reader</span>
                </button>
              )}
              {pdfUrl && (
                <a
                  href={pdfUrl}
                  download={resource.title || 'document.pdf'}
                  className="btn-editorial-ghost py-2 px-4"
                >
                  <Download className="h-3.5 w-3.5 text-[var(--pdf)]" />
                  <span>Download File</span>
                </a>
              )}
            </div>
          </div>
        )}

        {/* Continuous Page Rendering Stack */}
        {!isLoading && !errorMessage && pdfDoc && (
          Array.from({ length: numPages }, (_, i) => i + 1).map((pageNum) => (
            <PdfPageCanvas
              key={`pdf-page-${pageNum}`}
              pdfDoc={pdfDoc}
              pageNumber={pageNum}
              zoom={zoom}
              onInView={handlePageInView}
            />
          ))
        )}
      </div>
    </div>
  );
}

interface PdfPageCanvasProps {
  pdfDoc: pdfjsLib.PDFDocumentProxy;
  pageNumber: number;
  zoom: number;
  onInView: (pageNumber: number) => void;
}

function PdfPageCanvas({ pdfDoc, pageNumber, zoom, onInView }: PdfPageCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const wrapperRef = useRef<HTMLDivElement>(null);
  const [dimensions, setDimensions] = useState<{ width: number; height: number } | null>(null);

  useEffect(() => {
    let renderTask: any = null;
    let isCancelled = false;

    pdfDoc.getPage(pageNumber).then((page) => {
      if (isCancelled) return;

      const viewport = page.getViewport({ scale: zoom });
      setDimensions({ width: viewport.width, height: viewport.height });

      const canvas = canvasRef.current;
      if (!canvas) return;

      const outputScale = window.devicePixelRatio || 1;
      canvas.width = Math.floor(viewport.width * outputScale);
      canvas.height = Math.floor(viewport.height * outputScale);
      canvas.style.width = `${Math.floor(viewport.width)}px`;
      canvas.style.height = `${Math.floor(viewport.height)}px`;

      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      ctx.save();
      ctx.scale(outputScale, outputScale);

      renderTask = page.render({
        canvasContext: ctx,
        canvas: canvas,
        viewport,
      });

      renderTask.promise.catch((err: any) => {
        if (err?.name !== 'RenderingCancelledException' && !isCancelled) {
          console.error(`[PdfPageCanvas] Error rendering page ${pageNumber}:`, err);
        }
      });
    }).catch((err: any) => {
      if (!isCancelled) {
        console.error(`[PdfPageCanvas] Failed to load page ${pageNumber}:`, err);
      }
    });

    return () => {
      isCancelled = true;
      if (renderTask) {
        renderTask.cancel();
      }
    };
  }, [pdfDoc, pageNumber, zoom]);

  // Observer to track which page is actively scrolled into view
  useEffect(() => {
    const el = wrapperRef.current;
    if (!el) return;

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting && entry.intersectionRatio >= 0.5) {
            onInView(pageNumber);
          }
        }
      },
      { threshold: 0.5 }
    );

    observer.observe(el);
    return () => observer.disconnect();
  }, [onInView, pageNumber]);

  return (
    <div
      ref={wrapperRef}
      data-page-number={pageNumber}
      className="relative rounded-lg shadow-lg border border-[var(--border)] bg-white overflow-hidden transition-all duration-150"
      style={{
        width: dimensions ? `${dimensions.width}px` : 'auto',
        minHeight: dimensions ? `${dimensions.height}px` : '200px',
      }}
    >
      <canvas ref={canvasRef} className="block" />

      {/* Extensible Future Annotation Hook Overlay */}
      <div
        className="absolute inset-0 pointer-events-none pdf-page-annotation-overlay"
        data-page-overlay={pageNumber}
      />
    </div>
  );
}
