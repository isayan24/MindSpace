import type { FolderColorId, FolderIconId } from '@mindspace/shared';

export interface WorkspaceItem {
  id: string;
  userId: string;
  name: string;
  slug: string;
  icon?: FolderIconId | null;
  color?: FolderColorId | null;
  createdAt: string;
  updatedAt: string;
  _count?: {
    resources: number;
    nodes: number;
  };
}

export interface BreadcrumbAncestor {
  id: string;
  name: string;
}

export interface NodeItem {
  id: string;
  userId: string;
  workspaceId: string;
  parentNodeId: string | null;
  name: string;
  icon?: FolderIconId | null;
  color?: FolderColorId | null;
  nodeType: 'MANUAL' | 'SOURCE_GROUP';
  sourceGroupKey?: string | null;
  sortOrder: number | string;
  createdAt: string;
  updatedAt: string;
  _count?: {
    children: number;
    resources: number;
  };
}

export interface NodeDetailItem extends NodeItem {
  workspace: {
    id: string;
    name: string;
    slug: string;
  };
  children: NodeItem[];
  ancestors: BreadcrumbAncestor[];
}

export interface ResourceMetadata {
  ogImage?: string | null;
  favicon?: string | null;
  siteName?: string | null;
  canonicalUrl?: string | null;
  author?: string | null;
  originalFilename?: string | null;
  sizeBytes?: number | string | null;
  objectKey?: string | null;
  [key: string]: unknown;
}

export interface ResourceItem {
  id: string;
  userId: string;
  workspaceId: string | null;
  parentNodeId: string | null;
  type: 'URL' | 'TEXT' | 'IMAGE' | 'VIDEO' | 'FILE' | 'CANVAS';
  title: string;
  description: string | null;
  url: string | null;
  textContent: string | null;
  objectId: string | null;
  domain: string | null;
  mimeType: string | null;
  metadata: ResourceMetadata;
  sortOrder: number | string;
  createdAt: string;
  updatedAt: string;
  object?: {
    id: string;
    bucket?: string;
    key?: string;
    size?: number;
    mimeType?: string;
  } | null;
}

export interface ApiError {
  code: string;
  message: string;
  details?: unknown;
}

export interface DataRepository {
  workspaces: {
    list: () => Promise<WorkspaceItem[]>;
    get: (id: string) => Promise<WorkspaceItem>;
    create: (data: {
      name: string;
      slug?: string;
      icon?: FolderIconId | null;
      color?: FolderColorId | null;
    }) => Promise<WorkspaceItem>;
    update: (
      id: string,
      data: {
        name?: string;
        slug?: string;
        icon?: FolderIconId | null;
        color?: FolderColorId | null;
      }
    ) => Promise<WorkspaceItem>;
    delete: (id: string) => Promise<{ success: boolean }>;
  };

  nodes: {
    list: (
      workspaceId: string,
      optionsOrParentNodeId?: string | null | { parentNodeId?: string | null; all?: boolean }
    ) => Promise<NodeItem[]>;
    get: (nodeId: string) => Promise<NodeDetailItem>;
    create: (
      workspaceId: string,
      data: {
        name: string;
        parentNodeId?: string | null;
        icon?: FolderIconId | null;
        color?: FolderColorId | null;
      }
    ) => Promise<NodeItem>;
    createWithResources: (
      workspaceId: string,
      data: { name: string; parentNodeId?: string | null; resourceIds: string[] }
    ) => Promise<NodeItem>;
    update: (
      nodeId: string,
      data: { name?: string; icon?: FolderIconId | null; color?: FolderColorId | null }
    ) => Promise<NodeItem>;
    delete: (nodeId: string) => Promise<{ success: boolean }>;
    move: (
      nodeId: string,
      data: { workspaceId?: string; parentNodeId: string | null }
    ) => Promise<NodeItem>;
    reorder: (
      nodeId: string,
      data: { sortOrder: number; rebalance?: Array<{ id: string; sortOrder: number }> }
    ) => Promise<NodeItem>;
  };

  resources: {
    list: (params?: {
      workspaceId?: string | null;
      parentNodeId?: string | null;
    }) => Promise<ResourceItem[]>;
    get: (resourceId: string) => Promise<ResourceItem>;
    saveUrl: (data: {
      url: string;
      title?: string;
      description?: string;
      workspaceId?: string | null;
      parentNodeId?: string | null;
    }) => Promise<ResourceItem>;
    saveText: (data: {
      title: string;
      content: string;
      description?: string | null;
      workspaceId?: string | null;
      parentNodeId?: string | null;
    }) => Promise<ResourceItem>;
    uploadImage: (formData: FormData, options?: { signal?: AbortSignal }) => Promise<ResourceItem>;
    uploadFile: (formData: FormData, options?: { signal?: AbortSignal }) => Promise<ResourceItem>;
    openInSystemApp?: (objectIdOrResourceId: string) => Promise<{ success: boolean; error?: string }>;
    update: (
      resourceId: string,
      data: {
        title?: string;
        description?: string | null;
        content?: string;
        url?: string;
        metadata?: Record<string, unknown>;
      }
    ) => Promise<ResourceItem>;
    delete: (resourceId: string) => Promise<{ success: boolean }>;
    move: (
      resourceId: string,
      data: { workspaceId: string | null; parentNodeId?: string | null }
    ) => Promise<ResourceItem>;
    reorder: (
      resourceId: string,
      data: { sortOrder: number; rebalance?: Array<{ id: string; sortOrder: number }> }
    ) => Promise<ResourceItem>;
  };

  annotations: {
    listByUrl: (url: string) => Promise<AnnotationItem[]>;
    listByResource: (resourceId: string) => Promise<AnnotationItem[]>;
    create: (data: {
      id?: string;
      resourceId?: string | null;
      url: string;
      exactText: string;
      prefixText?: string | null;
      suffixText?: string | null;
      domSelector?: string | null;
      color?: 'yellow' | 'green' | 'blue' | 'coral';
      note?: string | null;
    }) => Promise<AnnotationItem>;
    update: (
      id: string,
      data: {
        color?: 'yellow' | 'green' | 'blue' | 'coral';
        note?: string | null;
        resourceId?: string | null;
      }
    ) => Promise<AnnotationItem>;
    delete: (id: string) => Promise<{ success: boolean }>;
  };

  batch: {
    move: (data: {
      resourceIds: string[];
      folderIds: string[];
      target: { workspaceId: string | null; parentNodeId: string | null };
    }) => Promise<{ movedResources: number; movedFolders: number }>;
    delete: (data: {
      resourceIds: string[];
      folderIds: string[];
    }) => Promise<{ deletedResources: number; deletedFolders: number }>;
  };

  scratchpads: {
    get: (workspaceId: string) => Promise<ScratchpadItem | null>;
    save: (
      workspaceId: string,
      data: {
        elements: unknown[];
        appState?: Record<string, unknown>;
        files?: Record<string, unknown>;
        version?: number;
      }
    ) => Promise<ScratchpadItem>;
  };
}

export interface ScratchpadItem {
  id: string;
  workspaceId: string;
  userId: string;
  elements: unknown[];
  appState: Record<string, unknown>;
  files: Record<string, unknown>;
  version: number;
  createdAt: string | number;
  updatedAt: string | number;
}

export interface AnnotationItem {
  id: string;
  userId: string;
  resourceId?: string | null;
  url: string;
  exactText: string;
  prefixText?: string | null;
  suffixText?: string | null;
  domSelector?: string | null;
  color: 'yellow' | 'green' | 'blue' | 'coral';
  note?: string | null;
  createdAt: string | number;
  updatedAt: string | number;
  deletedAt?: string | number | null;
}
