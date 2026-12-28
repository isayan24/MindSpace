import React, { useRef, useState } from 'react';
import Image from '@tiptap/extension-image';
import { NodeViewWrapper, ReactNodeViewRenderer, type NodeViewProps } from '@tiptap/react';
import { Loader2, AlertCircle, Trash2 } from 'lucide-react';
import { resolveMediaUrl } from '../../../lib/media';

function NoteImageNodeView({ node, updateAttributes, deleteNode, selected }: NodeViewProps) {
  const { src, alt, width, uploadStatus, uploadError } = node.attrs as {
    src: string;
    alt?: string;
    width?: number | null;
    uploadStatus?: 'uploading' | 'ready' | 'error';
    uploadError?: string | null;
  };

  const containerRef = useRef<HTMLDivElement>(null);
  const [isResizing, setIsResizing] = useState(false);

  const displaySrc =
    src && (src.startsWith('saveme-media://') || src.includes('/api/v1/media/objects/'))
      ? resolveMediaUrl({ url: src }) || src
      : src;

  const isUploading = uploadStatus === 'uploading';
  const isError = uploadStatus === 'error';

  const handleResizeStart = (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();

    const startX = e.clientX;
    const startWidth = containerRef.current?.getBoundingClientRect().width ?? 480;
    const parentWidth = containerRef.current?.parentElement?.getBoundingClientRect().width ?? 800;

    setIsResizing(true);

    const onMove = (moveEvent: MouseEvent) => {
      const nextWidth = Math.round(
        Math.max(120, Math.min(parentWidth, startWidth + (moveEvent.clientX - startX)))
      );
      updateAttributes({ width: nextWidth });
    };

    const onUp = () => {
      setIsResizing(false);
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
    };

    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
  };

  return (
    <NodeViewWrapper className="my-3 flex flex-col items-start">
      <div
        ref={containerRef}
        className={`group/img relative max-w-full rounded-lg overflow-hidden border transition-all ${
          selected || isResizing
            ? 'border-[var(--primary)] ring-2 ring-[var(--primary-soft)]'
            : 'border-[var(--border-subtle)] hover:border-[var(--border)]'
        } ${
          isError
            ? 'bg-red-500/5 border-red-500/30'
            : isUploading
            ? 'bg-[var(--surface-subtle)]'
            : 'bg-transparent'
        }`}
        style={{ width: width ? `${width}px` : 'auto' }}
        contentEditable={false}
      >
        {displaySrc ? (
          <img
            src={displaySrc}
            alt={alt || ''}
            draggable={false}
            className={`!my-0 block max-w-full h-auto rounded-lg select-none ${
              isUploading ? 'opacity-60' : 'opacity-100'
            }`}
          />
        ) : null}

        {isUploading && (
          <div className="absolute inset-0 flex items-center justify-center bg-black/25 backdrop-blur-[1px]">
            <div className="flex items-center gap-2 rounded-full bg-[var(--surface)]/95 px-3 py-1.5 text-xs font-medium text-[var(--text-primary)] shadow-sm">
              <Loader2 className="h-3.5 w-3.5 animate-spin text-[var(--primary)]" />
              <span>Uploading…</span>
            </div>
          </div>
        )}

        {isError && (
          <div className="flex items-center justify-between gap-3 px-3 py-2 text-xs text-red-600 dark:text-red-400">
            <div className="flex items-center gap-1.5 min-w-0">
              <AlertCircle className="h-3.5 w-3.5 shrink-0" />
              <span className="truncate">{uploadError || 'Image upload failed'}</span>
            </div>
            <button
              type="button"
              onClick={deleteNode}
              className="flex items-center gap-1 rounded px-2 py-0.5 hover:bg-red-500/10 font-medium cursor-pointer shrink-0"
            >
              <Trash2 className="h-3 w-3" />
              Remove
            </button>
          </div>
        )}

        {/* Delete button on hover */}
        {!isUploading && !isError && (
          <button
            type="button"
            onClick={deleteNode}
            title="Remove image"
            className="absolute top-2 right-2 flex h-7 w-7 items-center justify-center rounded-md bg-[var(--surface)]/90 border border-[var(--border)] text-[var(--text-muted)] opacity-0 group-hover/img:opacity-100 hover:text-red-500 hover:border-red-500/40 transition-all shadow-xs cursor-pointer"
          >
            <Trash2 className="h-3.5 w-3.5" />
          </button>
        )}

        {/* Right-edge resize handle */}
        {!isUploading && !isError && (
          <div
            onMouseDown={handleResizeStart}
            title="Drag to resize image"
            className="absolute top-0 right-0 bottom-0 w-2.5 cursor-ew-resize flex items-center justify-center opacity-0 group-hover/img:opacity-100 transition-opacity"
          >
            <div className="h-10 w-1 rounded-full bg-[var(--primary)]/80 shadow-xs" />
          </div>
        )}
      </div>
    </NodeViewWrapper>
  );
}

export const NoteImageExtension = Image.extend({
  name: 'image',

  addAttributes() {
    return {
      ...this.parent?.(),
      width: {
        default: null,
        parseHTML: (element) => {
          const raw = element.getAttribute('width') || element.style.width;
          if (!raw) return null;
          const parsed = Number.parseInt(String(raw), 10);
          return Number.isFinite(parsed) && parsed > 0 ? parsed : null;
        },
        renderHTML: (attributes) => {
          if (!attributes.width) return {};
          return { width: String(attributes.width) };
        },
      },
      uploadStatus: {
        default: 'ready',
        rendered: false,
      },
      uploadError: {
        default: null,
        rendered: false,
      },
      uploadId: {
        default: null,
        rendered: false,
      },
    };
  },

  addNodeView() {
    return ReactNodeViewRenderer(NoteImageNodeView);
  },
});
