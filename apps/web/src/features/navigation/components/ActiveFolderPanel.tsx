import { useState, useEffect } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { api, type NodeItem, type ResourceItem } from '../../../lib/api';
import {
  Folder,
  Globe,
  Plus,
  PanelLeftClose,
  FileText,
  Image as ImageIcon,
} from 'lucide-react';
import { toggleSidebar } from '../stores/sidebarStore';
import { AddResourceMenu, useExplorerModals } from '../../explorer';
import { useReorderFolders, useFolderTreeState } from '../../folders';
import { useReorderResources, useGroupingDetection } from '../../resources';
import {
  DndContext,
  DragOverlay,
  PointerSensor,
  useDroppable,
  useSensor,
  useSensors,
  closestCenter,
  type DragEndEvent,
  type DragStartEvent,
  type DragOverEvent,
  type DragMoveEvent,
} from '@dnd-kit/core';
import {
  SortableContext,
  verticalListSortingStrategy,
  arrayMove,
} from '@dnd-kit/sortable';
import { SortableSidebarFolderItem } from './SortableSidebarFolderItem';
import { SortableSidebarResourceItem } from './SortableSidebarResourceItem';
import { OpenTabsSection } from './OpenTabsSection';
import type { WorkspaceTab } from '../../browser/types';

export interface ActiveFolderPanelProps {
  workspaceId?: string;
  currentFolderId?: string | null;
  title: string;
  subtitle?: string;
  folders: NodeItem[];
  resources: ResourceItem[];
  activeResourceId: string | null;
  tabs?: WorkspaceTab[];
  activeTabId?: string | null;
  onSelectTab?: (tabId: string) => void;
  onCloseTab?: (tabId: string) => void;
  onCreateTab?: () => void;
  onInactivateTab?: (tabId: string) => void;
  onInactivateOtherTabs?: (tabId: string) => void;
  onReorderTabs?: (tabs: WorkspaceTab[]) => void;
  onPromoteTab?: (tabId: string, folderId?: string | null) => void;
  onSaveTabToFolder?: (tab: WorkspaceTab) => void;
  onOpenFolder: (folder: NodeItem) => void;
  onPreviewFolder?: (folder: NodeItem) => void;
  onSelectResource: (resource: ResourceItem) => void;
  // Optional overrides (defaults to useExplorerModals)
  onCreateFolder?: () => void;
  onSaveUrl?: () => void;
  onSaveText?: () => void;
  onSaveImage?: () => void;
  onEditResource?: (resource: ResourceItem) => void;
  onMoveResource?: (resource: ResourceItem) => void;
  onDeleteResource?: (resource: ResourceItem) => void;
  onRenameFolder?: (folder: NodeItem) => void;
  onMoveFolder?: (folder: NodeItem) => void;
  onDeleteFolder?: (folder: NodeItem) => void;
}

export function ActiveFolderPanel({
  workspaceId,
  currentFolderId,
  title,
  subtitle,
  folders,
  resources,
  activeResourceId,
  tabs,
  activeTabId,
  onSelectTab,
  onCloseTab,
  onCreateTab,
  onInactivateTab,
  onInactivateOtherTabs,
  onReorderTabs,
  onPromoteTab,
  onSaveTabToFolder,
  onOpenFolder,
  onPreviewFolder,
  onSelectResource,
  onCreateFolder,
  onSaveUrl,
  onSaveText,
  onSaveImage,
  onEditResource,
  onMoveResource,
  onDeleteResource,
  onRenameFolder,
  onMoveFolder,
  onDeleteFolder,
}: ActiveFolderPanelProps) {
  const modals = useExplorerModals();
  const queryClient = useQueryClient();
  const treeState = useFolderTreeState('sidebar', workspaceId || 'global');
  const [activeMenuResourceId, setActiveMenuResourceId] = useState<string | null>(null);
  const [activeMenuFolderId, setActiveMenuFolderId] = useState<string | null>(null);
  const [activeMenuTabId, setActiveMenuTabId] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  // Local state for 0ms instantaneous Drag and Drop feedback
  const [folderItems, setFolderItems] = useState<NodeItem[]>(folders);
  const [resourceItems, setResourceItems] = useState<ResourceItem[]>(resources);

  useEffect(() => {
    setFolderItems((prev) => {
      if (prev === folders) return prev;
      if (
        prev.length === folders.length &&
        prev.every(
          (item, i) =>
            item.id === folders[i]?.id &&
            item.name === folders[i]?.name &&
            item.icon === folders[i]?.icon &&
            item.color === folders[i]?.color,
        )
      ) {
        return prev;
      }
      return folders;
    });
  }, [folders]);

  useEffect(() => {
    setResourceItems((prev) => {
      if (prev === resources) return prev;
      if (prev.length === resources.length && prev.every((item, i) => item.id === resources[i]?.id)) {
        return prev;
      }
      return resources;
    });
  }, [resources]);

  const { reorder: reorderFolders } = useReorderFolders(workspaceId ?? '', currentFolderId ?? null);
  const { reorder: reorderResources } = useReorderResources(workspaceId ?? '', currentFolderId ?? null);

  const [activeId, setActiveId] = useState<string | null>(null);
  const [overId, setOverId] = useState<string | null>(null);

  // Grouping detection hook: 250ms dwell timer with window-level coordinate capture
  const grouping = useGroupingDetection({
    dwellMs: 250,
    isGroupableTarget: (aId, oId) =>
      resourceItems.some((r) => r.id === aId) && resourceItems.some((r) => r.id === oId),
  });

  const sensors = useSensors(
    useSensor(PointerSensor, {
      activationConstraint: {
        distance: 8,
      },
    }),
  );

  const activeFolder = folderItems.find((f) => f.id === activeId);
  const activeResource = resourceItems.find((r) => r.id === activeId);
  const activeTab = tabs?.find((t) => t.id === activeId);

  const { setNodeRef: setResourcesDropRef, isOver: isOverResourcesZone } = useDroppable({
    id: 'resources-drop-zone',
    data: { type: 'resources-section' },
  });

  const isDraggingUnsavedTab = Boolean(activeTab && !activeTab.resourceId);
  const isResourcesDropActive =
    isDraggingUnsavedTab &&
    (isOverResourcesZone ||
      overId === 'resources-drop-zone' ||
      resourceItems.some((r) => r.id === overId));

  const handleDragStart = (event: DragStartEvent) => {
    setActiveId(String(event.active.id));
    setOverId(null);
    grouping.onDragStart(event);
  };

  const handleDragMove = (event: DragMoveEvent) => {
    grouping.onDragMove(event);
  };

  const handleDragOver = (event: DragOverEvent) => {
    setOverId(event.over ? String(event.over.id) : null);
  };

  const handleDragCancel = () => {
    grouping.onDragCancel();
    setActiveId(null);
    setOverId(null);
  };

  const handleDragEnd = async (event: DragEndEvent) => {
    const targetGroupId = grouping.onDragEnd();
    const { active, over } = event;
    setActiveId(null);
    setOverId(null);

    if (!over || active.id === over.id) return;

    const aRes = resourceItems.find((r) => r.id === active.id);
    const aFld = folderItems.find((f) => f.id === active.id);
    const aTab = tabs?.find((t) => t.id === active.id);
    const oFld = folderItems.find((f) => f.id === over.id);
    const oRes = resourceItems.find((r) => r.id === over.id);
    const oTab = tabs?.find((t) => t.id === over.id);

    // 0. Dragging Workspace Tab over Folder -> Promote Tab to Folder Resource
    if (aTab && oFld) {
      if (!aTab.resourceId) {
        onPromoteTab?.(aTab.id, oFld.id);
      }
      return;
    }

    // 0a. Dragging Workspace Tab over Resources section or a Resource -> Promote Tab to current level
    const overIsSidebarResource = over.data?.current?.type === 'sidebar-resource';
    if (aTab && (over.id === 'resources-drop-zone' || oRes || overIsSidebarResource)) {
      if (!aTab.resourceId) {
        const targetRes = overIsSidebarResource
          ? (over.data?.current?.resource as ResourceItem | undefined)
          : oRes;
        const targetFolderId = targetRes?.parentNodeId ?? currentFolderId ?? null;
        onPromoteTab?.(aTab.id, targetFolderId);
      }
      return;
    }

    // 0b. Dragging Workspace Tab over Workspace Tab -> Reorder Tabs
    if (aTab && oTab && tabs && onReorderTabs) {
      const oldIdx = tabs.findIndex((t) => t.id === aTab.id);
      const newIdx = tabs.findIndex((t) => t.id === oTab.id);
      if (oldIdx !== -1 && newIdx !== -1) {
        const reordered = arrayMove(tabs, oldIdx, newIdx);
        onReorderTabs(reordered);
      }
      return;
    }

    // 1. Dragging Resource over Folder -> Move into that folder
    if (aRes && oFld) {
      if (!workspaceId) return;
      setResourceItems((prev) => prev.filter((r) => r.id !== aRes.id));
      setFolderItems((prev) =>
        prev.map((f) =>
          f.id === oFld.id
            ? {
                ...f,
                _count: {
                  ...f._count,
                  resources: (f._count?.resources ?? 0) + 1,
                  children: f._count?.children ?? 0,
                },
              }
            : f,
        ),
      );

      try {
        await api.resources.move(aRes.id, {
          workspaceId,
          parentNodeId: oFld.id,
        });
        queryClient.invalidateQueries({ queryKey: ['resources', workspaceId] });
        queryClient.invalidateQueries({ queryKey: ['nodes', workspaceId] });
        if (currentFolderId) {
          queryClient.invalidateQueries({ queryKey: ['node', currentFolderId] });
        }
        queryClient.invalidateQueries({ queryKey: ['node', oFld.id] });
      } catch {
        setResourceItems(resources);
        setFolderItems(folders);
      }
      return;
    }

    // 2. Dragging Resource over another Resource -> Group into Folder (dwell locked) OR Reorder
    if (aRes && oRes) {
      if (targetGroupId === oRes.id) {
        modals.openCreateGroupFolder([aRes, oRes]);
        return;
      }

      const oldIdx = resourceItems.findIndex((r) => r.id === aRes.id);
      const newIdx = resourceItems.findIndex((r) => r.id === oRes.id);
      if (oldIdx !== -1 && newIdx !== -1) {
        const reordered = arrayMove(resourceItems, oldIdx, newIdx);
        setResourceItems(reordered);
        reorderResources(aRes.id, oRes.id, resourceItems);
      }
      return;
    }

    // 3. Dragging Folder over Folder -> Reorder folders
    if (aFld && oFld) {
      const oldIdx = folderItems.findIndex((f) => f.id === aFld.id);
      const newIdx = folderItems.findIndex((f) => f.id === oFld.id);
      if (oldIdx !== -1 && newIdx !== -1) {
        const reordered = arrayMove(folderItems, oldIdx, newIdx);
        setFolderItems(reordered);
        reorderFolders(aFld.id, oFld.id, folderItems);
      }
      return;
    }
  };

  // Resolved modal actions (prop override or explorer modal context)
  const handleCreateFolder = onCreateFolder || (() => modals.openCreateFolder());
  const handleSaveUrl = onSaveUrl || (() => modals.openSaveUrl());
  const handleSaveText = onSaveText || (() => modals.openSaveText());
  const handleSaveImage = onSaveImage || (() => modals.openSaveImage());
  const handleSaveFile = () => modals.openSaveFile();
  const handleEditResource = onEditResource || ((res) => modals.openEditResource(res));
  const handleMoveResource = onMoveResource || ((res) => modals.openMoveResource(res));
  const handleDeleteResource = onDeleteResource || ((res) => modals.openDeleteResource(res));
  const handleRenameFolder = onRenameFolder || ((fld) => modals.openRenameFolder(fld));
  const handleMoveFolder = onMoveFolder || ((fld) => modals.openMoveFolder(fld));
  const handleDeleteFolder = onDeleteFolder || ((fld) => modals.openDeleteFolder(fld));

  // Close menus on outside click
  useEffect(() => {
    function handleClickOutside(e: MouseEvent) {
      const target = e.target as HTMLElement | null;
      if (target?.closest?.('[data-menu-container]')) {
        return;
      }
      setActiveMenuResourceId(null);
      setActiveMenuFolderId(null);
      setActiveMenuTabId(null);
    }
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  return (
    <div className="ds-sidebar flex h-full w-64 shrink-0 flex-col border-r border-[var(--border)] bg-[var(--surface)] select-none">
      {/* 1. Header with Title & Action Controls */}
      <div className="flex h-14 items-center justify-between border-b border-[var(--border-subtle)] px-3 gap-2">
        <div className="flex items-center gap-2 min-w-0 flex-1">
          {/* Full Sidebar Collapse Button */}
          <button
            type="button"
            onClick={toggleSidebar}
            title="Collapse sidebar (Ctrl+B)"
            aria-label="Collapse sidebar"
            className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-[var(--text-muted)] hover:bg-[var(--surface-hover)] hover:text-[var(--text-primary)] transition-colors cursor-pointer"
          >
            <PanelLeftClose className="h-4 w-4" />
          </button>

          <div className="min-w-0 flex-1">
            <h2 className="truncate text-xs font-bold text-[var(--text-primary)] leading-tight" title={title}>
              {title}
            </h2>
            {subtitle && (
              <p className="truncate text-[10px] text-[var(--text-muted)] mt-0.5">{subtitle}</p>
            )}
          </div>
        </div>

        {/* Master Add Resource & Folder Dropdown (Sleek 28px Icon Button) */}
        <div className="flex items-center shrink-0">
          <AddResourceMenu
            onNewNote={handleSaveText}
            onSaveLink={handleSaveUrl}
            onUploadImage={handleSaveImage}
            onUploadFile={handleSaveFile}
            onNewFolder={handleCreateFolder}
            iconOnly={true}
            triggerTitle="Add note, link, image, or folder"
            align="right"
            showFolderOption={true}
            triggerClassName="flex h-7 w-7 items-center justify-center rounded-md border border-[var(--border)] bg-[var(--surface)] text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--surface-hover)] hover:border-[var(--primary)]/40 transition-all cursor-pointer shadow-2xs"
          />
        </div>
      </div>

      {/* 2. Scrollable Section for Folders & Resources */}
      <DndContext
        sensors={sensors}
        collisionDetection={closestCenter}
        onDragStart={handleDragStart}
        onDragMove={handleDragMove}
        onDragOver={handleDragOver}
        onDragEnd={handleDragEnd}
        onDragCancel={handleDragCancel}
      >
        <div className="flex-1 overflow-y-auto px-2 py-3 space-y-4">
          {/* OPEN TABS (SCRATCHPAD) SECTION */}
          {tabs && onSelectTab && onCloseTab && onCreateTab && (
            <OpenTabsSection
              tabs={tabs}
              activeTabId={activeTabId ?? null}
              activeMenuTabId={activeMenuTabId}
              setActiveMenuTabId={setActiveMenuTabId}
              onSelectTab={onSelectTab}
              onCloseTab={onCloseTab}
              onCreateTab={onCreateTab}
              onInactivateTab={onInactivateTab || (() => {})}
              onInactivateOtherTabs={onInactivateOtherTabs || (() => {})}
              onSaveToFolder={onSaveTabToFolder}
            />
          )}

          {/* SUB-FOLDERS SECTION */}
          <div className="space-y-1">
            <div className="flex items-center justify-between px-2 pb-1 text-[10px] font-bold tracking-wider text-[var(--text-muted)] uppercase">
              <span>Folders ({folderItems.length})</span>
            <button
              type="button"
              onClick={handleCreateFolder}
              className="text-[10px] hover:text-[var(--text-primary)] transition-colors cursor-pointer"
            >
              <Plus className="h-3 w-3" />
            </button>
          </div>

            {folderItems.length === 0 ? (
              <div className="rounded-lg px-2 py-2 text-center text-[11px] text-[var(--text-muted)]">
                No sub-folders
              </div>
            ) : (
              <SortableContext
                items={folderItems.map((f) => f.id)}
                strategy={verticalListSortingStrategy}
              >
                <div className="space-y-0.5">
                  {folderItems.map((folder) => {
                    const childCount =
                      (folder._count?.children ?? 0) + (folder._count?.resources ?? 0);
                    const isFolderMenuOpen = activeMenuFolderId === folder.id;
                    const isDropTarget = (!!activeResource || !!activeTab) && overId === folder.id;

                    return (
                      <SortableSidebarFolderItem
                        key={folder.id}
                        folder={folder}
                        childCount={childCount}
                        workspaceId={workspaceId}
                        isFolderMenuOpen={isFolderMenuOpen}
                        isDropTarget={isDropTarget}
                        onOpenFolder={onOpenFolder}
                        onPreviewFolder={onPreviewFolder}
                        setActiveMenuFolderId={setActiveMenuFolderId}
                        handleRenameFolder={handleRenameFolder}
                        handleMoveFolder={handleMoveFolder}
                        handleDeleteFolder={handleDeleteFolder}
                        treeState={treeState}
                        activeResourceId={activeResourceId}
                        activeMenuFolderId={activeMenuFolderId}
                        activeMenuResourceId={activeMenuResourceId}
                        setActiveMenuResourceId={setActiveMenuResourceId}
                        copiedId={copiedId}
                        setCopiedId={setCopiedId}
                        tabs={tabs}
                        onInactivateTab={onInactivateTab}
                        onInactivateOtherTabs={onInactivateOtherTabs}
                        onCloseTab={onCloseTab}
                        onSelectResource={onSelectResource}
                        onEditResource={onEditResource || modals.openEditResource}
                        onMoveResource={onMoveResource || modals.openMoveResource}
                        onDeleteResource={onDeleteResource || modals.openDeleteResource}
                      />
                    );
                  })}
                </div>
              </SortableContext>
            )}
          </div>

        {/* SAVED RESOURCES SECTION */}
        <div
          ref={setResourcesDropRef}
          className={`space-y-1 pt-2 border-t border-[var(--border-subtle)] rounded-lg transition-all ${
            isResourcesDropActive
              ? 'ring-2 ring-[var(--primary)] bg-[var(--primary-soft)]/40 px-1 pb-2'
              : isDraggingUnsavedTab
              ? 'ring-1 ring-dashed ring-[var(--primary)]/40 px-1 pb-1'
              : ''
          }`}
        >
          <div className="flex items-center justify-between px-2 pb-1 text-[10px] font-bold tracking-wider text-[var(--text-muted)] uppercase">
            <span>Resources ({resourceItems.length})</span>
            <div className="flex items-center gap-1.5">
              {isResourcesDropActive && (
                <span className="text-[9px] font-semibold normal-case tracking-normal text-[var(--primary)] bg-[var(--primary)]/10 px-1.5 py-0.5 rounded">
                  Drop to save
                </span>
              )}
              <AddResourceMenu
                onNewNote={handleSaveText}
                onSaveLink={handleSaveUrl}
                onUploadImage={handleSaveImage}
                onUploadFile={handleSaveFile}
                iconOnly={true}
                align="right"
                showFolderOption={false}
                triggerTitle="Add Resource"
                triggerClassName="flex h-4 w-4 items-center justify-center rounded text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--surface-hover)] transition-colors cursor-pointer"
              />
            </div>
          </div>

          {resourceItems.length === 0 ? (
            <div className="rounded-lg px-2 py-2 text-center text-[11px] text-[var(--text-muted)]">
              No resources
            </div>
          ) : (
            <SortableContext
              items={resourceItems.map((r) => r.id)}
              strategy={verticalListSortingStrategy}
            >
              <div className="space-y-0.5">
                {resourceItems.map((resource) => {
                  const isSelected = activeResourceId === resource.id;
                  const isMenuOpen = activeMenuResourceId === resource.id;
                  const isGroupingTarget = grouping.groupingTargetId === resource.id;
                  const associatedTab = tabs?.find(
                    (t) => t.resourceId === resource.id || (resource.url && t.url === resource.url)
                  );

                  return (
                    <SortableSidebarResourceItem
                      key={resource.id}
                      resource={resource}
                      isSelected={isSelected}
                      isMenuOpen={isMenuOpen}
                      associatedTab={associatedTab}
                      onInactivateTab={onInactivateTab}
                      onInactivateOtherTabs={onInactivateOtherTabs}
                      onCloseTab={onCloseTab}
                      isGroupingTarget={isGroupingTarget}
                      isDisplacementFrozen={grouping.isDisplacementFrozen}
                      onSelectResource={onSelectResource}
                      setActiveMenuResourceId={setActiveMenuResourceId}
                      onEditResource={handleEditResource}
                      onMoveResource={handleMoveResource}
                      onDeleteResource={handleDeleteResource}
                      copiedId={copiedId}
                      setCopiedId={setCopiedId}
                    />
                  );
                })}
              </div>
            </SortableContext>
          )}
        </div>
      </div>

      {/* Drag Overlay: compact elevated badge */}
      <DragOverlay dropAnimation={null}>
        {activeFolder ? (
          <div className="flex items-center gap-2 rounded-lg bg-[var(--surface)] border border-amber-500/80 px-2.5 py-1.5 shadow-xl text-xs font-medium text-[var(--text-primary)]">
            <Folder className="h-3.5 w-3.5 text-amber-500" />
            <span className="truncate max-w-[150px]">{activeFolder.name}</span>
          </div>
        ) : activeResource ? (
          <div className="flex items-center gap-2 rounded-lg bg-[var(--surface)] border border-[var(--primary)] px-2.5 py-1.5 shadow-xl text-xs font-medium text-[var(--text-primary)]">
            {activeResource.type === 'TEXT' ? (
              <FileText className="h-3.5 w-3.5 text-purple-500" />
            ) : activeResource.type === 'IMAGE' ? (
              <ImageIcon className="h-3.5 w-3.5 text-emerald-500" />
            ) : (
              <Globe className="h-3.5 w-3.5 text-blue-500" />
            )}
            <span className="truncate max-w-[150px]">{activeResource.title}</span>
          </div>
        ) : activeTab ? (
          <div className="flex items-center gap-2 rounded-lg bg-[var(--surface)] border border-cyan-500/80 px-2.5 py-1.5 shadow-xl text-xs font-medium text-[var(--text-primary)]">
            <Globe className="h-3.5 w-3.5 text-cyan-400" />
            <span className="truncate max-w-[150px]">{activeTab.title || 'New Tab'}</span>
          </div>
        ) : null}
      </DragOverlay>
    </DndContext>
  </div>
);
}
