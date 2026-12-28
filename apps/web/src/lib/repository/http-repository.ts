import ky, { isHTTPError } from 'ky';
import type {
  DataRepository,
  WorkspaceItem,
  NodeItem,
  NodeDetailItem,
  ResourceItem,
  AnnotationItem,
  ScratchpadItem,
  ApiError,
} from './types';

const BASE_URL = import.meta.env.VITE_API_URL || 'http://localhost:4000';
export const API_BASE = `${BASE_URL}/api/v1`;

interface ApiResponse<T> {
  data: T;
  error?: ApiError;
}

export const apiClient = ky.create({
  prefix: API_BASE,
  credentials: 'include',
  timeout: 30000,
  retry: {
    limit: 2,
    methods: ['get'],
    statusCodes: [408, 429, 500, 502, 503, 504],
  },
  hooks: {
    beforeError: [
      async ({ error }) => {
        if (isHTTPError(error)) {
          try {
            const body = (await error.response.json()) as { error?: ApiError };
            if (body?.error?.message) {
              error.message = body.error.message;
            }
          } catch {
            // Keep default message if body is not JSON
          }
        }
        return error;
      },
    ],
  },
});

export const httpRepository: DataRepository = {
  workspaces: {
    list: (): Promise<WorkspaceItem[]> =>
      apiClient
        .get('workspaces')
        .json<ApiResponse<WorkspaceItem[]>>()
        .then((res) => res.data),

    get: (id: string): Promise<WorkspaceItem> =>
      apiClient
        .get(`workspaces/${id}`)
        .json<ApiResponse<WorkspaceItem>>()
        .then((res) => res.data),

    create: (data: { name: string; slug?: string; icon?: string | null; color?: string | null }): Promise<WorkspaceItem> =>
      apiClient
        .post('workspaces', { json: data })
        .json<ApiResponse<WorkspaceItem>>()
        .then((res) => res.data),

    update: (
      id: string,
      data: { name?: string; slug?: string; icon?: string | null; color?: string | null }
    ): Promise<WorkspaceItem> =>
      apiClient
        .patch(`workspaces/${id}`, { json: data })
        .json<ApiResponse<WorkspaceItem>>()
        .then((res) => res.data),

    delete: (id: string): Promise<{ success: boolean }> =>
      apiClient
        .delete(`workspaces/${id}`)
        .json<ApiResponse<{ success: boolean }>>()
        .then((res) => res.data),
  },

  nodes: {
    list: (
      workspaceId: string,
      optionsOrParentNodeId?: string | null | { parentNodeId?: string | null; all?: boolean }
    ): Promise<NodeItem[]> => {
      let searchParams: Record<string, string> | undefined = undefined;
      if (typeof optionsOrParentNodeId === 'string') {
        searchParams = { parentNodeId: optionsOrParentNodeId };
      } else if (optionsOrParentNodeId && typeof optionsOrParentNodeId === 'object') {
        searchParams = {};
        if (optionsOrParentNodeId.parentNodeId) {
          searchParams.parentNodeId = optionsOrParentNodeId.parentNodeId;
        }
        if (optionsOrParentNodeId.all) {
          searchParams.all = 'true';
        }
      }
      return apiClient
        .get(`workspaces/${workspaceId}/nodes`, { searchParams })
        .json<ApiResponse<NodeItem[]>>()
        .then((res) => res.data);
    },

    get: (nodeId: string): Promise<NodeDetailItem> =>
      apiClient
        .get(`nodes/${nodeId}`)
        .json<ApiResponse<NodeDetailItem>>()
        .then((res) => res.data),

    create: (
      workspaceId: string,
      data: { name: string; parentNodeId?: string | null; icon?: string | null; color?: string | null }
    ): Promise<NodeItem> =>
      apiClient
        .post(`workspaces/${workspaceId}/nodes`, { json: data })
        .json<ApiResponse<NodeItem>>()
        .then((res) => res.data),

    createWithResources: (
      workspaceId: string,
      data: { name: string; parentNodeId?: string | null; resourceIds: string[] }
    ): Promise<NodeItem> =>
      apiClient
        .post(`workspaces/${workspaceId}/nodes/create-with-resources`, { json: data })
        .json<ApiResponse<NodeItem>>()
        .then((res) => res.data),

    update: (
      nodeId: string,
      data: { name?: string; icon?: string | null; color?: string | null }
    ): Promise<NodeItem> =>
      apiClient
        .patch(`nodes/${nodeId}`, { json: data })
        .json<ApiResponse<NodeItem>>()
        .then((res) => res.data),

    delete: (nodeId: string): Promise<{ success: boolean }> =>
      apiClient
        .delete(`nodes/${nodeId}`)
        .json<ApiResponse<{ success: boolean }>>()
        .then((res) => res.data),

    move: (
      nodeId: string,
      data: { workspaceId?: string; parentNodeId: string | null }
    ): Promise<NodeItem> =>
      apiClient
        .post(`nodes/${nodeId}/move`, { json: data })
        .json<ApiResponse<NodeItem>>()
        .then((res) => res.data),

    reorder: (
      nodeId: string,
      data: { sortOrder: number; rebalance?: Array<{ id: string; sortOrder: number }> }
    ): Promise<NodeItem> =>
      apiClient
        .patch(`nodes/${nodeId}/reorder`, { json: data })
        .json<ApiResponse<NodeItem>>()
        .then((res) => res.data),
  },

  resources: {
    list: (params?: {
      workspaceId?: string | null;
      parentNodeId?: string | null;
    }): Promise<ResourceItem[]> => {
      const searchParams: Record<string, string> = {};
      if (params?.workspaceId !== undefined) {
        searchParams.workspaceId = params.workspaceId === null ? 'null' : params.workspaceId;
      }
      if (params?.parentNodeId !== undefined) {
        searchParams.parentNodeId = params.parentNodeId === null ? 'null' : params.parentNodeId;
      }
      return apiClient
        .get('resources', { searchParams })
        .json<ApiResponse<ResourceItem[]>>()
        .then((res) => res.data);
    },

    get: (resourceId: string): Promise<ResourceItem> =>
      apiClient
        .get(`resources/${resourceId}`)
        .json<ApiResponse<ResourceItem>>()
        .then((res) => res.data),

    saveUrl: (data: {
      url: string;
      title?: string;
      description?: string;
      workspaceId?: string | null;
      parentNodeId?: string | null;
    }): Promise<ResourceItem> =>
      apiClient
        .post('resources/url', { json: data })
        .json<ApiResponse<ResourceItem>>()
        .then((res) => res.data),

    saveText: (data: {
      title: string;
      content: string;
      description?: string | null;
      workspaceId?: string | null;
      parentNodeId?: string | null;
    }): Promise<ResourceItem> =>
      apiClient
        .post('resources/text', { json: data })
        .json<ApiResponse<ResourceItem>>()
        .then((res) => res.data),

    uploadImage: (formData: FormData, options?: { signal?: AbortSignal }): Promise<ResourceItem> =>
      apiClient
        .post('resources/image', {
          body: formData,
          timeout: 180000,
          signal: options?.signal,
        })
        .json<ApiResponse<ResourceItem>>()
        .then((res) => res.data),

    uploadFile: (formData: FormData, options?: { signal?: AbortSignal }): Promise<ResourceItem> =>
      apiClient
        .post('resources/file', {
          body: formData,
          timeout: 180000,
          signal: options?.signal,
        })
        .json<ApiResponse<ResourceItem>>()
        .then((res) => res.data),

    update: (
      resourceId: string,
      data: {
        title?: string;
        description?: string | null;
        content?: string;
        url?: string;
        metadata?: Record<string, unknown>;
      }
    ): Promise<ResourceItem> =>
      apiClient
        .patch(`resources/${resourceId}`, { json: data })
        .json<ApiResponse<ResourceItem>>()
        .then((res) => res.data),

    delete: (resourceId: string): Promise<{ success: boolean }> =>
      apiClient
        .delete(`resources/${resourceId}`)
        .json<ApiResponse<{ success: boolean }>>()
        .then((res) => res.data),

    move: (
      resourceId: string,
      data: { workspaceId: string | null; parentNodeId?: string | null }
    ): Promise<ResourceItem> =>
      apiClient
        .post(`resources/${resourceId}/move`, { json: data })
        .json<ApiResponse<ResourceItem>>()
        .then((res) => res.data),

    reorder: (
      resourceId: string,
      data: { sortOrder: number; rebalance?: Array<{ id: string; sortOrder: number }> }
    ): Promise<ResourceItem> =>
      apiClient
        .patch(`resources/${resourceId}/reorder`, { json: data })
        .json<ApiResponse<ResourceItem>>()
        .then((res) => res.data),
  },

  annotations: {
    listByUrl: (url: string): Promise<AnnotationItem[]> =>
      apiClient
        .get('annotations', { searchParams: { url } })
        .json<ApiResponse<AnnotationItem[]>>()
        .then((res) => res.data)
        .catch((err: unknown) => {
          // Web API does not yet expose REST /api/v1/annotations routes; treat 404 as empty
          // while still surfacing network and 5xx failures.
          const status = (err as { response?: { status?: number } })?.response?.status;
          if (status === 404) return [];
          throw err;
        }),

    listByResource: (resourceId: string): Promise<AnnotationItem[]> =>
      apiClient
        .get(`resources/${resourceId}/annotations`)
        .json<ApiResponse<AnnotationItem[]>>()
        .then((res) => res.data)
        .catch((err: unknown) => {
          const status = (err as { response?: { status?: number } })?.response?.status;
          if (status === 404) return [];
          throw err;
        }),

    create: (data: any): Promise<AnnotationItem> =>
      apiClient
        .post('annotations', { json: data })
        .json<ApiResponse<AnnotationItem>>()
        .then((res) => res.data),

    update: (id: string, data: any): Promise<AnnotationItem> =>
      apiClient
        .patch(`annotations/${id}`, { json: data })
        .json<ApiResponse<AnnotationItem>>()
        .then((res) => res.data),

    delete: (id: string): Promise<{ success: boolean }> =>
      apiClient
        .delete(`annotations/${id}`)
        .json<ApiResponse<{ success: boolean }>>()
        .then((res) => res.data),
  },

  batch: {
    move: (data: {
      resourceIds: string[];
      folderIds: string[];
      target: { workspaceId: string | null; parentNodeId: string | null };
    }): Promise<{ movedResources: number; movedFolders: number }> =>
      apiClient
        .post('batch/move', { json: data })
        .json<ApiResponse<{ movedResources: number; movedFolders: number }>>()
        .then((res) => res.data),

    delete: (data: {
      resourceIds: string[];
      folderIds: string[];
    }): Promise<{ deletedResources: number; deletedFolders: number }> =>
      apiClient
        .post('batch/delete', { json: data })
        .json<ApiResponse<{ deletedResources: number; deletedFolders: number }>>()
        .then((res) => res.data),
  },

  scratchpads: {
    get: (workspaceId: string): Promise<ScratchpadItem | null> =>
      apiClient
        .get(`workspaces/${workspaceId}/scratchpad`)
        .json<ApiResponse<ScratchpadItem | null>>()
        .then((res) => res.data)
        .catch((err) => {
          if (isHTTPError(err) && err.response.status === 404) {
            return null;
          }
          throw err;
        }),

    save: (
      workspaceId: string,
      data: { elements: unknown[]; appState?: Record<string, unknown>; files?: Record<string, unknown>; version?: number }
    ): Promise<ScratchpadItem> =>
      apiClient
        .put(`workspaces/${workspaceId}/scratchpad`, { json: data })
        .json<ApiResponse<ScratchpadItem>>()
        .then((res) => res.data),
  },
};
