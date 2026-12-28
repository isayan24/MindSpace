import { Plus } from 'lucide-react';
import { SortableContext, verticalListSortingStrategy } from '@dnd-kit/sortable';
import type { WorkspaceTab } from '../../browser/types';
import { SortableSidebarTabItem } from './SortableSidebarTabItem';

export interface OpenTabsSectionProps {
  tabs: WorkspaceTab[];
  activeTabId: string | null;
  activeMenuTabId: string | null;
  setActiveMenuTabId: (id: string | null) => void;
  onSelectTab: (tabId: string) => void;
  onCloseTab: (tabId: string) => void;
  onCreateTab: () => void;
  onInactivateTab: (tabId: string) => void;
  onInactivateOtherTabs: (tabId: string) => void;
  onSaveToFolder?: (tab: WorkspaceTab) => void;
}

export function OpenTabsSection({
  tabs,
  activeTabId,
  activeMenuTabId,
  setActiveMenuTabId,
  onSelectTab,
  onCloseTab,
  onCreateTab,
  onInactivateTab,
  onInactivateOtherTabs,
  onSaveToFolder,
}: OpenTabsSectionProps) {
  return (
    <div className="space-y-1">
      {/* Section Header */}
      <div className="flex items-center justify-between px-2 pb-1 text-[10px] font-bold tracking-wider text-[var(--text-muted)] uppercase select-none">
        <span>Open Tabs ({tabs.length})</span>
        <button
          type="button"
          onClick={() => onCreateTab()}
          title="New Tab (Ctrl+T)"
          className="flex h-5 w-5 items-center justify-center rounded text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--surface-hover)] transition-colors cursor-pointer"
        >
          <Plus className="h-3 w-3" />
        </button>
      </div>

      {/* Tabs List */}
      {tabs.length === 0 ? (
        <button
          type="button"
          onClick={() => onCreateTab()}
          className="flex w-full items-center justify-center gap-1.5 rounded-lg border border-dashed border-[var(--border)] py-2 text-[11px] text-[var(--text-muted)] hover:border-[var(--border-strong)] hover:text-[var(--text-primary)] hover:bg-[var(--surface-hover)] transition-colors cursor-pointer"
        >
          <Plus className="h-3 w-3" />
          <span>New Tab (Ctrl+T)</span>
        </button>
      ) : (
        <SortableContext
          items={tabs.map((t) => t.id)}
          strategy={verticalListSortingStrategy}
        >
          <div className="space-y-0.5">
            {tabs.map((tab) => (
              <SortableSidebarTabItem
                key={tab.id}
                tab={tab}
                isActive={tab.id === activeTabId}
                isMenuOpen={activeMenuTabId === tab.id}
                onSelectTab={onSelectTab}
                onCloseTab={onCloseTab}
                onInactivateTab={onInactivateTab}
                onInactivateOtherTabs={onInactivateOtherTabs}
                onSaveToFolder={onSaveToFolder}
                setActiveMenuTabId={setActiveMenuTabId}
              />
            ))}
          </div>
        </SortableContext>
      )}
    </div>
  );
}
