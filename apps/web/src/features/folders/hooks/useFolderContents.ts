import { useQuery } from '@tanstack/react-query';
import { api, type NodeItem, type ResourceItem } from '../../../lib/api';

const EMPTY_FOLDERS: NodeItem[] = Object.freeze([]) as unknown as NodeItem[];
const EMPTY_RESOURCES: ResourceItem[] = Object.freeze([]) as unknown as ResourceItem[];

export function useFolderContents(
  workspaceId?: string,
  folderId?: string | null,
  enabled = true
) {
  // folderId can be null (representing workspace root) or string (representing sub-folder)
  const isQueryEnabled = Boolean(workspaceId && enabled);
  const normalizedFolderId = folderId ?? null;

  const {
    data: childFolders = EMPTY_FOLDERS,
    isLoading: isLoadingFolders,
    isError: isFoldersError,
    error: foldersError,
    refetch: refetchFolders,
  } = useQuery<NodeItem[]>({
    queryKey: normalizedFolderId
      ? ['nodes', workspaceId, normalizedFolderId]
      : ['nodes', workspaceId],
    queryFn: () =>
      workspaceId
        ? api.nodes.list(workspaceId, normalizedFolderId ? normalizedFolderId : undefined)
        : Promise.resolve([]),
    enabled: isQueryEnabled,
    staleTime: 1000 * 60 * 2,
  });

  const {
    data: childResources = EMPTY_RESOURCES,
    isLoading: isLoadingResources,
    isError: isResourcesError,
    error: resourcesError,
    refetch: refetchResources,
  } = useQuery<ResourceItem[]>({
    queryKey: ['resources', workspaceId, normalizedFolderId],
    queryFn: () =>
      workspaceId
        ? api.resources.list({ workspaceId, parentNodeId: normalizedFolderId })
        : Promise.resolve([]),
    enabled: isQueryEnabled,
    staleTime: 1000 * 60 * 2,
  });

  const isLoading = isLoadingFolders || isLoadingResources;
  const isError = isFoldersError || isResourcesError;
  const totalCount = childFolders.length + childResources.length;

  return {
    childFolders,
    childResources,
    isLoading,
    isError,
    foldersError,
    resourcesError,
    totalCount,
    refetchFolders,
    refetchResources,
  };
}
