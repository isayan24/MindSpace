import {
  Folder,
  Pencil,
  FileText,
  Clock,
  Calendar,
  FolderPlus,
  MoveRight,
  Trash2,
  X,
  Palette,
} from 'lucide-react';
import type { NodeItem, WorkspaceItem } from '../../../../lib/api';
import { formatDate, formatRelativeTime } from '../../../../lib/date';
import { useExplorerModals } from '../../context/ExplorerModalContext';
import { AddResourceMenu } from './AddResourceMenu';
import { ContainerIconBox } from '../ContainerIcon';

export interface ContainerDetailsPanelProps {
  title: string;
  type: 'container' | 'workspace';
  resourceCount: number;
  folderCount: number;
  createdAt?: string;
  updatedAt?: string;
  currentNode?: NodeItem | null;
  currentWorkspace?: WorkspaceItem | null;
  onClose: () => void;
}

export function ContainerDetailsPanel({
  title,
  type,
  resourceCount,
  folderCount,
  createdAt,
  updatedAt,
  currentNode,
  currentWorkspace,
  onClose,
}: ContainerDetailsPanelProps) {
  const modals = useExplorerModals();
  const isContainer = type === 'container';

  const handleRename = () => {
    if (isContainer && currentNode) {
      modals.openRenameFolder(currentNode);
    }
  };

  const handleAddSubfolder = () => {
    if (isContainer && currentNode) {
      modals.openCreateFolder(currentNode);
    } else {
      modals.openCreateFolder(null);
    }
  };

  const handleMove = () => {
    if (isContainer && currentNode) {
      modals.openMoveFolder(currentNode);
    }
  };

  const handleDelete = () => {
    if (isContainer && currentNode) {
      modals.openDeleteFolder(currentNode);
    }
  };

  return (
    <aside className="flex h-full w-80 shrink-0 flex-col border-l border-[var(--border)] bg-[var(--surface)] text-[var(--text-primary)] transition-all">
      {/* 1. Header / Tab Navigation */}
      <div className="flex h-14 shrink-0 items-center justify-between border-b border-[var(--border)] px-5">
        <div className="flex items-center gap-4">
          <div className="border-b-2 border-[var(--primary)] pb-3.5 pt-4 text-xs font-bold text-[var(--text-primary)]">
            Details
          </div>
        </div>

        <button
          type="button"
          onClick={onClose}
          title="Close details panel"
          className="flex h-7 w-7 items-center justify-center rounded-lg text-[var(--text-muted)] hover:bg-[var(--surface-hover)] hover:text-[var(--text-primary)] transition-colors cursor-pointer"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {/* 2. Scrollable Details Body */}
      <div className="flex-1 overflow-y-auto p-5 space-y-6">
        {/* Container Overview Card */}
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <ContainerIconBox
              icon={isContainer ? currentNode?.icon : currentWorkspace?.icon}
              color={isContainer ? currentNode?.color : currentWorkspace?.color}
              size="lg"
              className="h-11 w-11 rounded-xl"
            />

            <div className="min-w-0 flex-1">
              <h2 className="truncate text-base font-bold tracking-tight text-[var(--text-primary)]" title={title}>
                {title}
              </h2>
              <p className="text-xs font-medium text-[var(--text-muted)]">
                {isContainer ? 'Container' : 'Workspace'}
              </p>
            </div>
          </div>

          {isContainer && (
            <button
              type="button"
              onClick={handleRename}
              title="Rename container"
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-[var(--text-muted)] hover:bg-[var(--surface-hover)] hover:text-[var(--text-primary)] transition-colors cursor-pointer"
            >
              <Pencil className="h-3.5 w-3.5" />
            </button>
          )}
        </div>

        {/* 3. Stats Section */}
        <div className="space-y-3">
          <h3 className="text-[11px] font-bold uppercase tracking-wider text-[var(--text-muted)]">
            Stats
          </h3>

          <div className="space-y-2.5 text-xs text-[var(--text-secondary)]">
            <div className="flex items-center gap-2.5">
              <FileText className="h-4 w-4 shrink-0 text-[var(--text-muted)]" />
              <span>
                <strong className="font-semibold text-[var(--text-primary)]">{resourceCount}</strong>{' '}
                {resourceCount === 1 ? 'resource' : 'resources'}
              </span>
            </div>

            <div className="flex items-center gap-2.5">
              <Folder className="h-4 w-4 shrink-0 text-[var(--text-muted)]" />
              <span>
                <strong className="font-semibold text-[var(--text-primary)]">{folderCount}</strong>{' '}
                {folderCount === 1 ? 'child container' : 'child containers'}
              </span>
            </div>

            {updatedAt && (
              <div className="flex items-center gap-2.5">
                <Clock className="h-4 w-4 shrink-0 text-[var(--text-muted)]" />
                <span>Updated {formatRelativeTime(updatedAt)}</span>
              </div>
            )}

            {createdAt && (
              <div className="flex items-center gap-2.5">
                <Calendar className="h-4 w-4 shrink-0 text-[var(--text-muted)]" />
                <span>Created {formatDate(createdAt)}</span>
              </div>
            )}
          </div>
        </div>

        {/* 4. Actions Section */}
        <div className="space-y-2 pt-2 border-t border-[var(--border-subtle)]">
          <h3 className="text-[11px] font-bold uppercase tracking-wider text-[var(--text-muted)] mb-2">
            Actions
          </h3>

          {/* Add Resource with Dropdown Menu */}
          <AddResourceMenu
            onUploadImage={() => modals.openSaveImage({ parentFolder: currentNode })}
            onUploadFile={() => modals.openSaveFile({ parentFolder: currentNode })}
            onNewNote={() => modals.openSaveText({ parentFolder: currentNode })}
            onSaveLink={() => modals.openSaveUrl({ parentFolder: currentNode })}
            showFolderOption={false}
            variant="sidebar"
            triggerLabel="Add resource"
            triggerClassName="flex w-full items-center justify-between rounded-lg px-2.5 py-2 text-xs font-semibold text-[var(--text-primary)] hover:bg-[var(--surface-hover)] transition-colors cursor-pointer"
            align="left"
          />

          {/* Add Container */}
          <button
            type="button"
            onClick={handleAddSubfolder}
            className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-xs font-semibold text-[var(--text-primary)] hover:bg-[var(--surface-hover)] transition-colors cursor-pointer text-left"
          >
            <FolderPlus className="h-4 w-4 text-amber-500" />
            <span>Add container</span>
          </button>

          {/* Rename */}
          {isContainer && (
            <button
              type="button"
              onClick={handleRename}
              className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-xs font-semibold text-[var(--text-primary)] hover:bg-[var(--surface-hover)] transition-colors cursor-pointer text-left"
            >
              <Pencil className="h-4 w-4 text-[var(--text-muted)]" />
              <span>Rename</span>
            </button>
          )}

          {/* Change Icon / Customize */}
          {(isContainer ? currentNode : currentWorkspace) && (
            <button
              type="button"
              onClick={() => {
                if (isContainer && currentNode) {
                  modals.openCustomizeFolder(currentNode);
                } else if (!isContainer && currentWorkspace) {
                  modals.openCustomizeWorkspace(currentWorkspace);
                }
              }}
              className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-xs font-semibold text-[var(--text-primary)] hover:bg-[var(--surface-hover)] transition-colors cursor-pointer text-left"
            >
              <Palette className="h-4 w-4 text-[var(--text-muted)]" />
              <span>Change icon</span>
            </button>
          )}

          {/* Move to... */}
          {isContainer && (
            <button
              type="button"
              onClick={handleMove}
              className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-xs font-semibold text-[var(--text-primary)] hover:bg-[var(--surface-hover)] transition-colors cursor-pointer text-left"
            >
              <MoveRight className="h-4 w-4 text-[var(--text-muted)]" />
              <span>Move to...</span>
            </button>
          )}

          {/* Delete Container */}
          {isContainer && (
            <button
              type="button"
              onClick={handleDelete}
              className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-xs font-semibold text-rose-600 dark:text-rose-400 hover:bg-rose-500/10 transition-colors cursor-pointer text-left"
            >
              <Trash2 className="h-4 w-4 text-rose-500" />
              <span>Delete container</span>
            </button>
          )}
        </div>
      </div>
    </aside>
  );
}
