import React from 'react';
import { useSortable } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { FolderPlus } from 'lucide-react';
import { ResourceCard, type ResourceCardProps } from './ResourceCard';

export interface SortableResourceCardProps extends ResourceCardProps {
  isGroupingTarget?: boolean;
  isDisplacementFrozen?: boolean;
}

export function SortableResourceCard({
  isGroupingTarget = false,
  isDisplacementFrozen = false,
  ...props
}: SortableResourceCardProps) {
  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id: props.resource.id });

  // Freeze sortable displacement when grouping is active or displacement is frozen (70/15/15 rule)
  const shouldFreeze = isGroupingTarget || isDisplacementFrozen;
  const style: React.CSSProperties = {
    transform: shouldFreeze ? undefined : CSS.Translate.toString(transform),
    transition: isGroupingTarget ? 'all 150ms cubic-bezier(0.2, 0, 0, 1)' : transition,
  };

  return (
    <div
      ref={setNodeRef}
      style={style}
      className={`relative touch-none transition-all h-full w-full ${
        isDragging ? 'opacity-30 pointer-events-none' : ''
      } ${
        isGroupingTarget
          ? 'ring-2 ring-[var(--primary)] ring-offset-2 ring-offset-[var(--background)] rounded-lg scale-[1.02] shadow-xl z-20'
          : ''
      }`}
    >
      <ResourceCard
        {...props}
        dragHandleProps={{ ...attributes, ...listeners }}
        isDragging={isDragging}
      />
      {isGroupingTarget && (
        <div className="absolute inset-0 pointer-events-none flex items-center justify-center bg-[var(--primary)]/10 backdrop-blur-[1px] rounded-lg border-2 border-[var(--primary)] animate-in fade-in zoom-in-95 duration-150 z-30">
          <div className="flex items-center gap-1.5 bg-[var(--surface)] text-[var(--primary)] border border-[var(--primary)]/30 px-3 py-1.5 rounded-full shadow-lg text-xs font-semibold">
            <FolderPlus className="h-3.5 w-3.5" />
            <span>Group into New Folder</span>
          </div>
        </div>
      )}
    </div>
  );
}
