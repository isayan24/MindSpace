import { useState } from 'react';
import { ChevronsRight } from 'lucide-react';
import { AncestorSpine } from './AncestorSpine';
import { ActiveFolderPanel } from './ActiveFolderPanel';
import type { NodeItem, ResourceItem } from '../../../lib/api';
import type { WorkspaceTab } from '../../browser/types';

export interface AncestorItem {
  id: string;
  name: string;
  type: 'workspace' | 'container';
  onClick: () => void;
}

export interface CascadingSidebarProps {
  workspaceId?: string;
  currentFolderId?: string | null;
  ancestors: AncestorItem[];
  activeTitle: string;
  activeSubtitle?: string;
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
  // Optional overrides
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

export function CascadingSidebar({
  workspaceId,
  currentFolderId,
  ancestors,
  activeTitle,
  activeSubtitle,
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
}: CascadingSidebarProps) {
  const [areParentRailsCollapsed, setAreParentRailsCollapsed] = useState(false);
  const hasParentRails = ancestors.length > 0;

  return (
    <div className="flex h-full shrink-0 select-none overflow-hidden">
      {/* 1. Ancestor Rails (Cascading Spines) */}
      {hasParentRails && (
        <>
          {areParentRailsCollapsed ? (
            <button
              type="button"
              onClick={() => setAreParentRailsCollapsed(false)}
              title="Expand ancestor rails"
              aria-label="Expand ancestor rails"
              className="ds-sidebar-rail flex h-full w-4 shrink-0 flex-col items-center justify-center border-r border-[var(--border)] bg-[var(--surface)] hover:bg-[var(--surface-hover)] transition-colors cursor-pointer group select-none"
            >
              <ChevronsRight className="h-3 w-3 text-[var(--text-muted)] group-hover:text-[var(--text-primary)] transition-colors" />
            </button>
          ) : (
            <div className="flex h-full shrink-0 transition-all duration-200 overflow-hidden opacity-100">
              {ancestors.map((ancestor, index) => (
                <AncestorSpine
                  key={ancestor.id}
                  id={ancestor.id}
                  name={ancestor.name}
                  type={ancestor.type}
                  onClick={ancestor.onClick}
                  index={index}
                  onToggleCollapse={() => setAreParentRailsCollapsed(true)}
                />
              ))}
            </div>
          )}
        </>
      )}

      {/* 2. Active Level Panel */}
      <ActiveFolderPanel
        workspaceId={workspaceId}
        currentFolderId={currentFolderId}
        title={activeTitle}
        subtitle={activeSubtitle}
        folders={folders}
        resources={resources}
        activeResourceId={activeResourceId}
        tabs={tabs}
        activeTabId={activeTabId}
        onSelectTab={onSelectTab}
        onCloseTab={onCloseTab}
        onCreateTab={onCreateTab}
        onInactivateTab={onInactivateTab}
        onInactivateOtherTabs={onInactivateOtherTabs}
        onReorderTabs={onReorderTabs}
        onPromoteTab={onPromoteTab}
        onSaveTabToFolder={onSaveTabToFolder}
        onOpenFolder={onOpenFolder}
        onPreviewFolder={onPreviewFolder}
        onSelectResource={onSelectResource}
        onCreateFolder={onCreateFolder}
        onSaveUrl={onSaveUrl}
        onSaveText={onSaveText}
        onSaveImage={onSaveImage}
        onEditResource={onEditResource}
        onMoveResource={onMoveResource}
        onDeleteResource={onDeleteResource}
        onRenameFolder={onRenameFolder}
        onMoveFolder={onMoveFolder}
        onDeleteFolder={onDeleteFolder}
      />
    </div>
  );
}
