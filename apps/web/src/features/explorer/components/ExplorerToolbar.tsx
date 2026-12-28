import { PanelRight, PanelLeftClose, PanelLeftOpen, Globe, Sparkles } from "lucide-react";
import { ViewModeToggle, type ResourceViewMode } from "../../resources";
import type { ViewMode } from "../../../components/ui/ViewModeSwitcher";
import { useExplorerModals } from "../context/ExplorerModalContext";
import { AddResourceMenu } from "./inspector/AddResourceMenu";
import { SyncStatusPill } from "../../sync";
import { useSidebarStore, toggleSidebar } from "../../navigation";
import { scratchpadDockStore } from "../../scratchpad";

export interface ExplorerToolbarProps {
  breadcrumbs: React.ReactNode;
  activeView: ResourceViewMode | ViewMode;
  onViewChange: (mode: any) => void;
  isRightPanelOpen?: boolean;
  onToggleRightPanel?: () => void;
  onOpenBrowser?: () => void;
}

export function ExplorerToolbar({
  breadcrumbs,
  activeView,
  onViewChange,
  isRightPanelOpen = true,
  onToggleRightPanel,
  onOpenBrowser,
}: ExplorerToolbarProps) {
  const { openCreateFolder, openSaveUrl, openSaveText, openSaveImage, openSaveFile } =
    useExplorerModals();
  const isSidebarCollapsed = useSidebarStore();

  const currentViewMode: ResourceViewMode =
    activeView === "headlines" ||
    activeView === "list" ||
    activeView === "cards"
      ? activeView
      : activeView === "grid"
        ? "cards"
        : "cards";

  return (
    <header className="@container relative z-30 flex h-12 shrink-0 items-center justify-between gap-2 border-b border-[var(--border-subtle)] px-4 bg-[var(--scrim)] backdrop-blur-[9px]">
      <div className="flex items-center gap-2 text-xs text-[var(--text-muted)] min-w-0 flex-1">
        {!isSidebarCollapsed && (
          <button
            type="button"
            onClick={toggleSidebar}
            title={
              isSidebarCollapsed
                ? "Expand sidebar (Ctrl+B)"
                : "Collapse sidebar (Ctrl+B)"
            }
            aria-label={
              isSidebarCollapsed ? "Expand sidebar" : "Collapse sidebar"
            }
            className="flex h-7 w-7 items-center justify-center rounded-control text-[var(--text-muted)] hover:bg-[var(--surface-hover)] hover:text-[var(--text-primary)] transition-colors cursor-pointer shrink-0"
          >
            {isSidebarCollapsed ? (
              <PanelLeftOpen className="h-4 w-4" />
            ) : (
              <PanelLeftClose className="h-4 w-4" />
            )}
          </button>
        )}

        <div className="flex flex-nowrap">{breadcrumbs}</div>
        <SyncStatusPill />
      </div>

      <div className="flex items-center gap-2 shrink-0">
        <ViewModeToggle
          viewMode={currentViewMode}
          onChange={onViewChange}
          className="hidden sm:inline-flex"
        />

        <div className="flex items-center gap-2">
          {/* Browse Web in Canvas Button */}
          {onOpenBrowser && (
            <button
              type="button"
              onClick={onOpenBrowser}
              title="Open web browser in canvas"
              className="flex h-8 items-center gap-1.5 rounded-control border border-[var(--border)] bg-transparent px-2.5 font-mono text-[10.5px] uppercase tracking-[0.06em] font-medium text-[var(--text-primary)] hover:bg-[var(--surface-hover)] hover:border-[var(--primary)] transition-colors cursor-pointer"
            >
              <Globe className="h-3.5 w-3.5 text-[var(--text-secondary)] shrink-0" />
              <span className="hidden @[640px]:inline">Browse</span>
            </button>
          )}

          {/* Whiteboard Scratchpad Button */}
          <button
            type="button"
            onClick={() => scratchpadDockStore.toggle()}
            title="Toggle Workspace Whiteboard (Ctrl+Shift+E)"
            className="flex h-8 items-center gap-1.5 rounded-control border border-[var(--border)] bg-transparent px-2.5 font-mono text-[10.5px] uppercase tracking-[0.06em] font-medium text-[var(--text-primary)] hover:bg-[var(--surface-hover)] hover:border-[var(--primary)] transition-colors cursor-pointer"
          >
            <Sparkles className="h-3.5 w-3.5 text-[var(--primary)] shrink-0" />
            <span className="hidden @[640px]:inline">Whiteboard</span>
          </button>

          {/* Unified Add Resource Dropdown Menu */}
          <AddResourceMenu
            onUploadImage={() => openSaveImage()}
            onUploadFile={() => openSaveFile()}
            onNewNote={() => openSaveText()}
            onSaveLink={() => openSaveUrl()}
            onNewFolder={() => openCreateFolder()}
            onNewWhiteboard={() => scratchpadDockStore.open()}
            triggerLabel="Add"
            variant="primary"
          />

          {/* Right Details Panel Toggle Button */}
          {onToggleRightPanel && (
            <button
              type="button"
              onClick={onToggleRightPanel}
              title={
                isRightPanelOpen ? "Hide details panel" : "Show details panel"
              }
              aria-label={
                isRightPanelOpen ? "Hide details panel" : "Show details panel"
              }
              className={`flex h-8 w-8 items-center justify-center rounded-control border transition-colors cursor-pointer ${
                isRightPanelOpen
                  ? "border-[var(--primary-border)] bg-[var(--primary-soft)] text-[var(--primary)]"
                  : "border-[var(--border)] bg-transparent text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--surface-hover)]"
              }`}
            >
              <PanelRight className="h-4 w-4" />
            </button>
          )}
        </div>
      </div>
    </header>
  );
}
