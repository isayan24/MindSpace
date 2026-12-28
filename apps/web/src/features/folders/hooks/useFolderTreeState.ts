import { useCallback, useSyncExternalStore } from 'react';
import { folderTreeStore, type FolderTreeScope } from '../stores/folderTreeStore';

export function useFolderTreeState(
  scope: FolderTreeScope = 'sidebar',
  workspaceId: string = 'global'
) {
  const expandedIds = useSyncExternalStore(
    (notify) => folderTreeStore.subscribe(notify),
    () => folderTreeStore.getExpandedIds(workspaceId, scope),
    () => folderTreeStore.getExpandedIds(workspaceId, scope)
  );

  const isExpanded = useCallback(
    (folderId: string) => {
      return folderTreeStore.isExpanded(workspaceId, folderId, scope);
    },
    [workspaceId, scope]
  );

  const toggle = useCallback(
    (folderId: string, descendantIds?: string[]) => {
      folderTreeStore.toggle(workspaceId, folderId, descendantIds, scope);
    },
    [workspaceId, scope]
  );

  const expand = useCallback(
    (folderId: string) => {
      folderTreeStore.expand(workspaceId, folderId, scope);
    },
    [workspaceId, scope]
  );

  const collapse = useCallback(
    (folderId: string, descendantIds?: string[]) => {
      folderTreeStore.collapse(workspaceId, folderId, descendantIds, scope);
    },
    [workspaceId, scope]
  );

  return {
    expandedIds,
    isExpanded,
    toggle,
    expand,
    collapse,
  };
}
