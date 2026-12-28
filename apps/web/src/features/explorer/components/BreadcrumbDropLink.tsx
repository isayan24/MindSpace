import React, { useState } from 'react';
import { Link } from '@tanstack/react-router';
import { decodeBatchDragData, MINDSPACE_BATCH_MIME } from '../utils/dragUtils';
import { useOptimisticMove } from '../hooks/useOptimisticMove';

export interface BreadcrumbDropLinkProps {
  to: string;
  params?: Record<string, any>;
  className?: string;
  target: {
    workspaceId: string | null;
    parentNodeId?: string | null;
  };
  destinationName: string;
  children: React.ReactNode;
}

export function BreadcrumbDropLink({
  to,
  params,
  className = '',
  target,
  destinationName,
  children,
}: BreadcrumbDropLinkProps) {
  const [isDragOver, setIsDragOver] = useState(false);
  const { moveOptimistic } = useOptimisticMove();

  const handleDragOver = (e: React.DragEvent) => {
    const isBatch =
      e.dataTransfer.types.includes(MINDSPACE_BATCH_MIME) ||
      e.dataTransfer.types.includes('application/json');
    if (!isBatch) return;

    e.preventDefault();
    e.stopPropagation();
    e.dataTransfer.dropEffect = 'move';
    setIsDragOver(true);
  };

  const handleDragLeave = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragOver(false);
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragOver(false);

    const batch = decodeBatchDragData(e);
    if (batch && (batch.resourceIds.length > 0 || batch.folderIds.length > 0)) {
      moveOptimistic({
        resourceIds: batch.resourceIds,
        folderIds: batch.folderIds,
        target,
        destinationName,
      });
    }
  };

  return (
    <Link
      to={to as any}
      params={params as any}
      onDragOver={handleDragOver}
      onDragLeave={handleDragLeave}
      onDrop={handleDrop}
      className={`${className} transition-all ${
        isDragOver
          ? 'bg-[var(--primary)]/20 text-[var(--primary)] ring-2 ring-[var(--primary)] rounded-md px-1.5 py-0.5 scale-105'
          : ''
      }`}
    >
      {children}
    </Link>
  );
}
