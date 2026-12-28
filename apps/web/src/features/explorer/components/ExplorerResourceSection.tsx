import { useState, useEffect } from 'react';
import type { ResourceItem } from '../../../lib/api';
import { Bookmark, ChevronRight } from 'lucide-react';
import {
  ResourceCard,
  ResourceHeadlinesRow,
  ResourceListItem,
  ResourceDropTarget,
  useReorderResources,
  type ResourceViewMode,
} from '../../resources';
import { useExplorerModals } from '../context/ExplorerModalContext';
import { useOptimisticMove } from '../hooks/useOptimisticMove';
import {
  decodeBatchDragData,
  isExternalFileDrag,
  isInternalBatchDrag,
} from '../utils/dragUtils';
import type { ViewMode } from '../../../components/ui/ViewModeSwitcher';
import {
  useExplorerSelection,
  type OrderedSelectionItem,
} from '../stores/useExplorerSelectionStore';

export interface ExplorerResourceSectionProps {
  workspaceId: string;
  resources: ResourceItem[];
  viewMode?: ResourceViewMode | ViewMode;
  parentNodeId?: string | null;
  allOrderedItems?: OrderedSelectionItem[];
  onSelectResource: (resource: ResourceItem) => void;
}

export function ExplorerResourceSection({
  workspaceId,
  resources,
  viewMode = 'cards',
  parentNodeId = null,
  allOrderedItems,
  onSelectResource,
}: ExplorerResourceSectionProps) {
  const [isCollapsed, setIsCollapsed] = useState(false);
  const [items, setItems] = useState<ResourceItem[]>(resources);
  const [isSectionDropTarget, setIsSectionDropTarget] = useState(false);
  const { openEditResource, openMoveResource, openDeleteResource, openCreateGroupFolder } =
    useExplorerModals();
  const { reorder } = useReorderResources(workspaceId, parentNodeId);
  const { moveOptimistic } = useOptimisticMove();
  const {
    isResourceSelected,
    toggleResource,
    selectRange,
    hasSelection,
    clearSelection,
  } = useExplorerSelection();

  // Sync local items whenever the underlying resources prop changes from server or cache
  useEffect(() => {
    setItems(resources);
  }, [resources]);

  if (resources.length === 0 && parentNodeId !== null) return null;

  const handleCardClick = (res: ResourceItem, e?: React.MouseEvent) => {
    if (e?.metaKey || e?.ctrlKey) {
      toggleResource(res.id, true);
      return;
    }
    if (e?.shiftKey && allOrderedItems) {
      selectRange(res.id, 'resource', allOrderedItems);
      return;
    }
    if (hasSelection) {
      clearSelection();
    }
    onSelectResource(res);
  };

  const handleReorder = (draggedIds: string[], targetId: string, position: 'before' | 'after') => {
    // If dragged items are already in this container, do normal intra-list reordering
    const areAllInCurrentList = draggedIds.every((id) => items.some((r) => r.id === id));
    if (areAllInCurrentList) {
      const reordered = reorder(draggedIds, targetId, position, items);
      if (reordered) {
        setItems(reordered);
      }
      return;
    }

    // Cross-container drop (e.g. from an expanded folder into this root section)
    moveOptimistic({
      resourceIds: draggedIds,
      target: {
        workspaceId,
        parentNodeId: parentNodeId ?? null,
      },
      destinationName: parentNodeId ? 'Folder' : 'Workspace Root',
    });
  };

  const handleSectionDragOver = (e: React.DragEvent) => {
    if (!isInternalBatchDrag(e)) return;

    e.preventDefault();
    e.stopPropagation();
    e.dataTransfer.dropEffect = 'move';
    setIsSectionDropTarget(true);
  };

  const handleSectionDragLeave = (e: React.DragEvent) => {
    // Never swallow external OS file drags; let them bubble to ExplorerView's upload zone
    if (isExternalFileDrag(e) || !isInternalBatchDrag(e)) return;
    e.preventDefault();
    e.stopPropagation();
    if (!e.currentTarget.contains(e.relatedTarget as Node)) {
      setIsSectionDropTarget(false);
    }
  };

  const handleSectionDrop = (e: React.DragEvent) => {
    // Never swallow external OS file drops; let them bubble to ExplorerView's upload zone
    if (isExternalFileDrag(e) || !isInternalBatchDrag(e)) return;
    e.preventDefault();
    e.stopPropagation();
    setIsSectionDropTarget(false);

    const batch = decodeBatchDragData(e);
    if (batch && (batch.resourceIds.length > 0 || batch.folderIds.length > 0)) {
      const targetParentId = parentNodeId ?? null;
      const isSameContainer =
        batch.sourceWorkspaceId === workspaceId &&
        (batch.sourceParentNodeId ?? null) === targetParentId;
      if (isSameContainer) {
        return;
      }
      moveOptimistic({
        resourceIds: batch.resourceIds,
        folderIds: batch.folderIds,
        target: {
          workspaceId,
          parentNodeId: targetParentId,
        },
        destinationName: parentNodeId ? 'Folder' : 'Workspace Root',
      });
    }
  };

  const handleGroup = (draggedResourceIds: string[], targetResource: ResourceItem) => {
    const draggedItems = items.filter((r) => draggedResourceIds.includes(r.id));
    const toGroup = draggedItems.some((r) => r.id === targetResource.id)
      ? draggedItems
      : [...draggedItems, targetResource];

    if (toGroup.length >= 2) {
      openCreateGroupFolder(toGroup);
    }
  };

  return (
    <section className="space-y-2">
      {/* Section Header */}
      <div
        onDragOver={handleSectionDragOver}
        onDragLeave={handleSectionDragLeave}
        onDrop={handleSectionDrop}
        className={`flex items-center justify-between p-1 rounded-md transition-all ${
          isSectionDropTarget
            ? 'bg-[var(--primary)]/15 ring-2 ring-[var(--primary)]/40 text-[var(--primary)]'
            : ''
        }`}
      >
        <button
          type="button"
          onClick={() => setIsCollapsed(!isCollapsed)}
          className="flex items-center gap-2 text-[11px] font-bold uppercase tracking-wider text-[var(--text-muted)] hover:text-[var(--text-primary)] transition-colors cursor-pointer"
        >
          <ChevronRight
            className={`h-3.5 w-3.5 transition-transform duration-150 ${
              isCollapsed ? '' : 'rotate-90'
            }`}
          />
          <div className="flex items-center gap-1.5">
            <Bookmark className="h-3.5 w-3.5 text-blue-500" />
            <span>Resources & Saves</span>
            <span className="font-mono rounded-full bg-[var(--surface-subtle)] border border-[var(--border)] px-1.5 py-0.2 text-[10px] font-semibold text-[var(--text-muted)]">
              {items.length}
            </span>
          </div>
        </button>

        {isSectionDropTarget && (
          <span className="text-[11px] font-semibold text-[var(--primary)] animate-pulse px-2 py-0.5 rounded bg-[var(--primary)]/10">
            Drop to move to {parentNodeId ? 'folder' : 'workspace root'}
          </span>
        )}
      </div>

      {/* Empty State Drop Target when Section has 0 Items */}
      {!isCollapsed && items.length === 0 && (
        <div
          onDragOver={handleSectionDragOver}
          onDragLeave={handleSectionDragLeave}
          onDrop={handleSectionDrop}
          className={`w-full py-6 px-4 border-2 border-dashed rounded-lg flex flex-col items-center justify-center gap-1.5 transition-all ${
            isSectionDropTarget
              ? 'border-[var(--primary)] bg-[var(--primary)]/10 text-[var(--primary)] scale-[1.01]'
              : 'border-[var(--border)] text-[var(--text-muted)] hover:border-[var(--border-strong)]'
          }`}
        >
          <Bookmark className="h-4 w-4 opacity-50 text-blue-500" />
          <span className="text-xs font-medium">
            {isSectionDropTarget
              ? `Drop items to move to ${parentNodeId ? 'folder' : 'workspace root'}`
              : `Drag resources here to move to ${parentNodeId ? 'folder' : 'workspace root'}`}
          </span>
        </div>
      )}

      {/* Resources Cards / Rows */}
      {!isCollapsed && items.length > 0 && (
        <div
          className="w-full"
          onDragOver={handleSectionDragOver}
          onDragLeave={handleSectionDragLeave}
          onDrop={handleSectionDrop}
        >
          {viewMode === 'headlines' ? (
            <div className="w-full divide-y divide-[var(--border-subtle)] border border-[var(--border)] rounded-lg bg-[var(--surface)] overflow-hidden shadow-xs">
              {items.map((resource) => (
                <ResourceDropTarget
                  key={resource.id}
                  resource={resource}
                  onReorder={handleReorder}
                  onGroup={handleGroup}
                >
                  <ResourceHeadlinesRow
                    resource={resource}
                    isSelected={isResourceSelected(resource.id)}
                    onToggleSelect={() => toggleResource(resource.id, true)}
                    onClick={handleCardClick}
                    onEdit={openEditResource}
                    onMove={openMoveResource}
                    onDelete={openDeleteResource}
                  />
                </ResourceDropTarget>
              ))}
            </div>
          ) : viewMode === 'list' ? (
            <div className="w-full divide-y divide-[var(--border-subtle)] border border-[var(--border)] rounded-lg bg-[var(--surface)] overflow-hidden shadow-xs">
              {items.map((resource) => (
                <ResourceDropTarget
                  key={resource.id}
                  resource={resource}
                  onReorder={handleReorder}
                  onGroup={handleGroup}
                >
                  <ResourceListItem
                    resource={resource}
                    isSelected={isResourceSelected(resource.id)}
                    onToggleSelect={() => toggleResource(resource.id, true)}
                    onClick={handleCardClick}
                    onEdit={openEditResource}
                    onMove={openMoveResource}
                    onDelete={openDeleteResource}
                  />
                </ResourceDropTarget>
              ))}
            </div>
          ) : (
            <div
              className={
                viewMode === 'document'
                  ? 'space-y-3.5 w-full'
                  : 'grid grid-cols-[repeat(auto-fill,minmax(260px,1fr))] gap-3.5 w-full'
              }
            >
              {items.map((resource) => (
                <ResourceDropTarget
                  key={resource.id}
                  resource={resource}
                  onReorder={handleReorder}
                  onGroup={handleGroup}
                >
                  <ResourceCard
                    resource={resource}
                    viewMode={viewMode === 'cards' ? 'cards' : viewMode}
                    isSelected={isResourceSelected(resource.id)}
                    onToggleSelect={() => toggleResource(resource.id, true)}
                    onClick={handleCardClick}
                    onEdit={openEditResource}
                    onMove={openMoveResource}
                    onDelete={openDeleteResource}
                  />
                </ResourceDropTarget>
              ))}
            </div>
          )}
        </div>
      )}
    </section>
  );
}
