import { createContext, useContext, useState, useMemo, useCallback } from 'react';
import { useNavigate } from '@tanstack/react-router';
import { useQueryClient } from '@tanstack/react-query';
import type { NodeItem, ResourceItem, WorkspaceItem } from '../../../lib/api';
import { toastStore } from '../../../components/ui/toast/toastStore';
import { createBlankNote, getNoteRouteTarget } from '../../notepad/utils/createBlankNote';
import {
  FolderAppearanceDialog,
  type CustomizeContainerTarget,
} from '../components/FolderAppearanceDialog';
import {
  CreateContainerDialog,
  CreateGroupFolderDialog,
  RenameContainerDialog,
  DeleteContainerDialog,
  MoveContainerDialog,
} from '../../folders';
import {
  SaveUrlDialog,
  SaveTextDialog,
  SaveImageDialog,
  SaveFileDialog,
  EditResourceDialog,
  DeleteResourceDialog,
  MoveResourceDialog,
} from '../../resources';

interface ExplorerModalContextValue {
  openCreateFolder: (parentFolder?: NodeItem | null) => void;
  openCreateGroupFolder: (resources: ResourceItem[]) => void;
  openRenameFolder: (node: NodeItem) => void;
  openDeleteFolder: (node: NodeItem) => void;
  openMoveFolder: (node: NodeItem) => void;
  openCustomizeFolder: (node: NodeItem) => void;
  openCustomizeWorkspace: (workspace: WorkspaceItem) => void;
  openSaveUrl: (options?: {
    parentFolder?: NodeItem | null;
    initialUrl?: string;
    initialTitle?: string;
  }) => void;
  openSaveText: (options?: {
    parentFolder?: NodeItem | null;
    initialTitle?: string;
    initialContent?: string;
  }) => void;
  openSaveImage: (options?: {
    parentFolder?: NodeItem | null;
    initialTitle?: string;
    initialFile?: File | null;
  }) => void;
  openSaveFile: (options?: {
    parentFolder?: NodeItem | null;
    initialFiles?: File[] | null;
  }) => void;
  openEditResource: (resource: ResourceItem) => void;
  openDeleteResource: (resource: ResourceItem) => void;
  openMoveResource: (resource: ResourceItem) => void;
}

const ExplorerModalContext = createContext<ExplorerModalContextValue | null>(null);

export interface ExplorerModalProviderProps {
  children: React.ReactNode;
  workspaceId?: string;
  currentFolderId?: string | null;
  currentFolderName?: string;
}

export function ExplorerModalProvider({
  children,
  workspaceId = '',
  currentFolderId,
  currentFolderName,
}: ExplorerModalProviderProps) {
  // Folder Dialog states
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [isCreateFolderOpen, setIsCreateFolderOpen] = useState(false);
  const [createParentFolder, setCreateParentFolder] = useState<NodeItem | null>(null);
  const [groupingResources, setGroupingResources] = useState<ResourceItem[] | null>(null);
  const [editingNode, setEditingNode] = useState<NodeItem | null>(null);
  const [deletingNode, setDeletingNode] = useState<NodeItem | null>(null);
  const [movingNode, setMovingNode] = useState<NodeItem | null>(null);
  const [customizeTarget, setCustomizeTarget] = useState<CustomizeContainerTarget | null>(null);

  // Resource Dialog states
  const [isSaveUrlOpen, setIsSaveUrlOpen] = useState(false);
  const [saveUrlParentFolder, setSaveUrlParentFolder] = useState<NodeItem | null>(null);
  const [saveUrlInitial, setSaveUrlInitial] = useState<{ url?: string; title?: string }>({});

  const [isSaveTextOpen, setIsSaveTextOpen] = useState(false);
  const [saveTextParentFolder, setSaveTextParentFolder] = useState<NodeItem | null>(null);
  const [saveTextInitial, setSaveTextInitial] = useState<{ content?: string; title?: string }>({});

  const [isSaveImageOpen, setIsSaveImageOpen] = useState(false);
  const [saveImageParentFolder, setSaveImageParentFolder] = useState<NodeItem | null>(null);
  const [saveImageInitial, setSaveImageInitial] = useState<{ file?: File | null; title?: string }>({});

  const [isSaveFileOpen, setIsSaveFileOpen] = useState(false);
  const [saveFileParentFolder, setSaveFileParentFolder] = useState<NodeItem | null>(null);
  const [saveFileInitial, setSaveFileInitial] = useState<{ files?: File[] | null }>({});

  const [editingResource, setEditingResource] = useState<ResourceItem | null>(null);
  const [deletingResource, setDeletingResource] = useState<ResourceItem | null>(null);
  const [movingResource, setMovingResource] = useState<ResourceItem | null>(null);

  const openCreateFolder = useCallback((parentFolder?: NodeItem | null) => {
    setCreateParentFolder(parentFolder ?? null);
    setIsCreateFolderOpen(true);
  }, []);

  const openCreateGroupFolder = useCallback((resources: ResourceItem[]) => {
    setGroupingResources(resources);
  }, []);

  const openRenameFolder = useCallback((node: NodeItem) => {
    setEditingNode(node);
  }, []);

  const openDeleteFolder = useCallback((node: NodeItem) => {
    setDeletingNode(node);
  }, []);

  const openMoveFolder = useCallback((node: NodeItem) => {
    setMovingNode(node);
  }, []);

  const openCustomizeFolder = useCallback((node: NodeItem) => {
    setCustomizeTarget({
      kind: 'node',
      id: node.id,
      name: node.name,
      workspaceId: node.workspaceId,
      icon: node.icon,
      color: node.color,
    });
  }, []);

  const openCustomizeWorkspace = useCallback((workspace: WorkspaceItem) => {
    setCustomizeTarget({
      kind: 'workspace',
      id: workspace.id,
      name: workspace.name,
      icon: workspace.icon,
      color: workspace.color,
    });
  }, []);

  const openSaveUrl = useCallback((options?: {
    parentFolder?: NodeItem | null;
    initialUrl?: string;
    initialTitle?: string;
  }) => {
    setSaveUrlParentFolder(options?.parentFolder ?? null);
    setSaveUrlInitial({
      url: options?.initialUrl,
      title: options?.initialTitle,
    });
    setIsSaveUrlOpen(true);
  }, []);

  const openSaveText = useCallback((options?: {
    parentFolder?: NodeItem | null;
    initialTitle?: string;
    initialContent?: string;
  }) => {
    // When pasting a text block / prefilled content, keep opening the popup dialog as before
    if (options?.initialContent && options.initialContent.trim().length > 0) {
      setSaveTextParentFolder(options.parentFolder ?? null);
      setSaveTextInitial({
        content: options.initialContent,
        title: options.initialTitle,
      });
      setIsSaveTextOpen(true);
      return;
    }

    // For "New Note", create a blank note immediately and open the live Notepad canvas
    const targetWorkspaceId = options?.parentFolder?.workspaceId || workspaceId || null;
    const targetParentNodeId =
      options?.parentFolder?.id ?? (currentFolderId !== undefined ? currentFolderId : null);

    void createBlankNote(
      {
        workspaceId: targetWorkspaceId,
        parentNodeId: targetParentNodeId,
        title: options?.initialTitle,
      },
      queryClient
    )
      .then((created) => {
        const route = getNoteRouteTarget({
          resourceId: created.id,
          workspaceId: created.workspaceId ?? targetWorkspaceId,
          parentNodeId: created.parentNodeId ?? targetParentNodeId,
        });
        void navigate(route as any);
      })
      .catch((err) => {
        console.error('[ExplorerModalContext] Failed to create blank note:', err);
        toastStore.addToast({
          type: 'error',
          title: err instanceof Error ? err.message : 'Failed to create note',
        });
      });
  }, [workspaceId, currentFolderId, queryClient, navigate]);

  const openSaveImage = useCallback((options?: {
    parentFolder?: NodeItem | null;
    initialTitle?: string;
    initialFile?: File | null;
  }) => {
    setSaveImageParentFolder(options?.parentFolder ?? null);
    setSaveImageInitial({
      file: options?.initialFile,
      title: options?.initialTitle,
    });
    setIsSaveImageOpen(true);
  }, []);

  const openSaveFile = useCallback((options?: {
    parentFolder?: NodeItem | null;
    initialFiles?: File[] | null;
  }) => {
    setSaveFileParentFolder(options?.parentFolder ?? null);
    setSaveFileInitial({
      files: options?.initialFiles,
    });
    setIsSaveFileOpen(true);
  }, []);

  const openEditResource = useCallback((resource: ResourceItem) => {
    setEditingResource(resource);
  }, []);

  const openDeleteResource = useCallback((resource: ResourceItem) => {
    setDeletingResource(resource);
  }, []);

  const openMoveResource = useCallback((resource: ResourceItem) => {
    setMovingResource(resource);
  }, []);

  const value = useMemo(
    () => ({
      openCreateFolder,
      openCreateGroupFolder,
      openRenameFolder,
      openDeleteFolder,
      openMoveFolder,
      openCustomizeFolder,
      openCustomizeWorkspace,
      openSaveUrl,
      openSaveText,
      openSaveImage,
      openSaveFile,
      openEditResource,
      openDeleteResource,
      openMoveResource,
    }),
    [
      openCreateFolder,
      openCreateGroupFolder,
      openRenameFolder,
      openDeleteFolder,
      openMoveFolder,
      openCustomizeFolder,
      openCustomizeWorkspace,
      openSaveUrl,
      openSaveText,
      openSaveImage,
      openSaveFile,
      openEditResource,
      openDeleteResource,
      openMoveResource,
    ],
  );

  return (
    <ExplorerModalContext.Provider value={value}>
      {children}

      {/* 1. Folder Dialogs */}
      <CreateContainerDialog
        isOpen={isCreateFolderOpen}
        onClose={() => {
          setIsCreateFolderOpen(false);
          setCreateParentFolder(null);
        }}
        workspaceId={workspaceId}
        parentNodeId={createParentFolder ? createParentFolder.id : (currentFolderId ?? null)}
        parentName={createParentFolder ? createParentFolder.name : currentFolderName}
      />

      <CreateGroupFolderDialog
        isOpen={!!groupingResources}
        onClose={() => setGroupingResources(null)}
        workspaceId={workspaceId}
        parentNodeId={currentFolderId ?? null}
        resources={groupingResources ?? []}
      />

      <RenameContainerDialog
        node={editingNode}
        isOpen={!!editingNode}
        onClose={() => setEditingNode(null)}
      />

      <DeleteContainerDialog
        node={deletingNode}
        isOpen={!!deletingNode}
        onClose={() => setDeletingNode(null)}
      />

      <MoveContainerDialog
        node={movingNode}
        currentWorkspaceId={workspaceId}
        isOpen={!!movingNode}
        onClose={() => setMovingNode(null)}
      />

      {/* 2. Resource Dialogs */}
      <SaveUrlDialog
        isOpen={isSaveUrlOpen}
        onClose={() => {
          setIsSaveUrlOpen(false);
          setSaveUrlParentFolder(null);
          setSaveUrlInitial({});
        }}
        workspaceId={workspaceId}
        parentNodeId={saveUrlParentFolder ? saveUrlParentFolder.id : (currentFolderId ?? null)}
        initialUrl={saveUrlInitial.url}
        initialTitle={saveUrlInitial.title}
      />

      <SaveTextDialog
        isOpen={isSaveTextOpen}
        onClose={() => {
          setIsSaveTextOpen(false);
          setSaveTextParentFolder(null);
          setSaveTextInitial({});
        }}
        workspaceId={workspaceId}
        parentNodeId={saveTextParentFolder ? saveTextParentFolder.id : (currentFolderId ?? null)}
        initialTitle={saveTextInitial.title}
        initialContent={saveTextInitial.content}
      />

      <SaveImageDialog
        isOpen={isSaveImageOpen}
        onClose={() => {
          setIsSaveImageOpen(false);
          setSaveImageParentFolder(null);
          setSaveImageInitial({});
        }}
        workspaceId={workspaceId}
        parentNodeId={saveImageParentFolder ? saveImageParentFolder.id : (currentFolderId ?? null)}
        initialTitle={saveImageInitial.title}
        initialFile={saveImageInitial.file}
      />

      <SaveFileDialog
        isOpen={isSaveFileOpen}
        onClose={() => {
          setIsSaveFileOpen(false);
          setSaveFileParentFolder(null);
          setSaveFileInitial({});
        }}
        workspaceId={workspaceId}
        parentNodeId={saveFileParentFolder ? saveFileParentFolder.id : (currentFolderId ?? null)}
        initialFiles={saveFileInitial.files}
      />

      <EditResourceDialog
        resource={editingResource}
        isOpen={!!editingResource}
        onClose={() => setEditingResource(null)}
      />

      <DeleteResourceDialog
        resource={deletingResource}
        isOpen={!!deletingResource}
        onClose={() => setDeletingResource(null)}
      />

      <MoveResourceDialog
        resource={movingResource}
        isOpen={!!movingResource}
        onClose={() => setMovingResource(null)}
      />

      <FolderAppearanceDialog
        target={customizeTarget}
        onClose={() => setCustomizeTarget(null)}
        onUpdated={(next) =>
          setCustomizeTarget((prev) => (prev ? { ...prev, ...next } : null))
        }
      />
    </ExplorerModalContext.Provider>
  );
}

export function useExplorerModals() {
  const context = useContext(ExplorerModalContext);
  if (!context) {
    return {
      openCreateFolder: () => {},
      openCreateGroupFolder: () => {},
      openRenameFolder: () => {},
      openDeleteFolder: () => {},
      openMoveFolder: () => {},
      openCustomizeFolder: () => {},
      openCustomizeWorkspace: () => {},
      openSaveUrl: () => {},
      openSaveText: () => {},
      openSaveImage: () => {},
      openSaveFile: () => {},
      openEditResource: () => {},
      openDeleteResource: () => {},
      openMoveResource: () => {},
    };
  }
  return context;
}
