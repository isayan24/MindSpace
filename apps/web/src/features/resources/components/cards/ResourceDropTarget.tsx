import React, { useState, useRef, useEffect } from 'react';
import type { ResourceItem } from '../../../../lib/api';
import {
  decodeBatchDragData,
  isExternalFileDrag,
  isInternalBatchDrag,
} from '../../../explorer';
import { FolderPlus } from 'lucide-react';

export interface ResourceDropTargetProps {
  resource: ResourceItem;
  children: React.ReactNode;
  onReorder?: (draggedIds: string[], targetId: string, position: 'before' | 'after') => void;
  onGroup?: (draggedResourceIds: string[], targetResource: ResourceItem) => void;
}

export function ResourceDropTarget({
  resource,
  children,
  onReorder,
  onGroup,
}: ResourceDropTargetProps) {
  const [dropPosition, setDropPosition] = useState<'before' | 'after' | 'group' | null>(null);
  const dwellTimerRef = useRef<NodeJS.Timeout | null>(null);

  useEffect(() => {
    return () => {
      if (dwellTimerRef.current) {
        clearTimeout(dwellTimerRef.current);
        dwellTimerRef.current = null;
      }
    };
  }, []);

  const handleDragOver = (e: React.DragEvent) => {
    if (!isInternalBatchDrag(e)) return;

    e.preventDefault();
    e.stopPropagation();
    e.dataTransfer.dropEffect = 'move';

    const rect = e.currentTarget.getBoundingClientRect();
    const relY = (e.clientY - rect.top) / rect.height;
    const isCenter = relY >= 0.25 && relY <= 0.75;
    const isAlt = e.altKey;

    if (isAlt) {
      if (dwellTimerRef.current) {
        clearTimeout(dwellTimerRef.current);
        dwellTimerRef.current = null;
      }
      setDropPosition('group');
      return;
    }

    if (dropPosition === 'group' && isCenter) {
      return;
    }

    const reorderPos = relY < 0.5 ? 'before' : 'after';

    if (isCenter) {
      if (!dwellTimerRef.current && dropPosition !== 'group') {
        dwellTimerRef.current = setTimeout(() => {
          setDropPosition('group');
          dwellTimerRef.current = null;
        }, 350);
      }
      if (dropPosition !== 'group') {
        setDropPosition(reorderPos);
      }
    } else {
      if (dwellTimerRef.current) {
        clearTimeout(dwellTimerRef.current);
        dwellTimerRef.current = null;
      }
      setDropPosition(reorderPos);
    }
  };

  const handleDragLeave = (e: React.DragEvent) => {
    // Never swallow external OS file drags; let them bubble to ExplorerView's upload zone
    if (isExternalFileDrag(e) || !isInternalBatchDrag(e)) return;
    e.preventDefault();
    e.stopPropagation();
    if (!e.currentTarget.contains(e.relatedTarget as Node)) {
      if (dwellTimerRef.current) {
        clearTimeout(dwellTimerRef.current);
        dwellTimerRef.current = null;
      }
      setDropPosition(null);
    }
  };

  const handleDrop = (e: React.DragEvent) => {
    // Never swallow external OS file drops; let them bubble to ExplorerView's upload zone
    if (isExternalFileDrag(e) || !isInternalBatchDrag(e)) return;
    e.preventDefault();
    e.stopPropagation();
    if (dwellTimerRef.current) {
      clearTimeout(dwellTimerRef.current);
      dwellTimerRef.current = null;
    }
    const pos = dropPosition;
    setDropPosition(null);

    const batch = decodeBatchDragData(e);
    if (!batch || (batch.resourceIds.length === 0 && batch.folderIds.length === 0)) return;

    // 1. Grouping into a new folder
    if (pos === 'group') {
      onGroup?.(batch.resourceIds, resource);
      return;
    }

    // 2. Intra-list reordering (single or multi-item)
    if (pos === 'before' || pos === 'after') {
      if (batch.resourceIds.length > 0 && !batch.resourceIds.includes(resource.id)) {
        onReorder?.(batch.resourceIds, resource.id, pos);
      }
    }
  };

  return (
    <div
      onDragOver={handleDragOver}
      onDragLeave={handleDragLeave}
      onDrop={handleDrop}
      className="relative w-full h-full"
    >
      {/* Top insertion line */}
      {dropPosition === 'before' && (
        <div className="absolute -top-1 left-0 right-0 h-1 bg-[var(--primary)] shadow-[0_0_8px_var(--primary)] rounded-full z-40 pointer-events-none animate-in fade-in duration-100" />
      )}

      {/* Main card or row */}
      {children}

      {/* Bottom insertion line */}
      {dropPosition === 'after' && (
        <div className="absolute -bottom-1 left-0 right-0 h-1 bg-[var(--primary)] shadow-[0_0_8px_var(--primary)] rounded-full z-40 pointer-events-none animate-in fade-in duration-100" />
      )}

      {/* Grouping highlight overlay */}
      {dropPosition === 'group' && (
        <div className="absolute inset-0 pointer-events-none flex items-center justify-center bg-[var(--primary)]/10 backdrop-blur-[1px] rounded-lg border-2 border-[var(--primary)] animate-in fade-in duration-100 z-30">
          <div className="flex items-center gap-1.5 bg-[var(--surface)] text-[var(--primary)] border border-[var(--primary)]/30 px-3 py-1.5 rounded-full shadow-lg text-xs font-semibold">
            <FolderPlus className="h-3.5 w-3.5" />
            <span>Group into New Folder</span>
          </div>
        </div>
      )}
    </div>
  );
}
