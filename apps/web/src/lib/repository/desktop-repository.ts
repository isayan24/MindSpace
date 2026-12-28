import type {
  DataRepository,
  WorkspaceItem,
  NodeItem,
  NodeDetailItem,
  ResourceItem,
  AnnotationItem,
  ScratchpadItem,
} from './types';
import type {
  SqliteWorkspace,
  SqliteNode,
  SqliteResource,
  SqliteAnnotation,
  NodeDetailResult,
} from '../../types/electron';
import { httpRepository } from './http-repository';

function getDb() {
  if (typeof window === 'undefined' || !window.mindSpaceDesktop?.db) {
    throw new Error('Desktop SQLite database is not available.');
  }
  return window.mindSpaceDesktop.db;
}

import type { FolderColorId, FolderIconId } from '@mindspace/shared';

function mapWorkspace(w: SqliteWorkspace): WorkspaceItem {
  return {
    id: w.id,
    userId: w.user_id,
    name: w.name,
    slug: w.slug,
    icon: (w.icon as FolderIconId | null) ?? null,
    color: (w.color as FolderColorId | null) ?? null,
    createdAt: new Date(w.created_at).toISOString(),
    updatedAt: new Date(w.updated_at).toISOString(),
    _count: {
      nodes: w.node_count ?? 0,
      resources: w.resource_count ?? 0,
    },
  };
}

function mapNode(n: SqliteNode): NodeItem {
  return {
    id: n.id,
    userId: n.user_id,
    workspaceId: n.workspace_id,
    parentNodeId: n.parent_node_id,
    name: n.name,
    icon: (n.icon as FolderIconId | null) ?? null,
    color: (n.color as FolderColorId | null) ?? null,
    nodeType: n.node_type,
    sourceGroupKey: n.source_group_key,
    sortOrder: n.sort_order,
    createdAt: new Date(n.created_at).toISOString(),
    updatedAt: new Date(n.updated_at).toISOString(),
    _count: {
      children: n.children_count ?? 0,
      resources: n.resource_count ?? 0,
    },
  };
}

function mapNodeDetail(detail: NodeDetailResult): NodeDetailItem {
  return {
    ...mapNode(detail),
    workspace: detail.workspace,
    children: detail.children.map(mapNode),
    ancestors: detail.ancestors,
  };
}

function mapResource(r: SqliteResource): ResourceItem {
  let parsedMeta = {};
  if (r.metadata) {
    try {
      parsedMeta = JSON.parse(r.metadata);
    } catch {
      parsedMeta = {};
    }
  }
  return {
    id: r.id,
    userId: r.user_id,
    workspaceId: r.workspace_id,
    parentNodeId: r.parent_node_id,
    type: r.type,
    title: r.title,
    description: r.description,
    url: r.url,
    textContent: r.text_content,
    objectId: r.object_id,
    domain: r.domain,
    mimeType: r.mime_type,
    metadata: parsedMeta,
    sortOrder: r.sort_order,
    createdAt: new Date(r.created_at).toISOString(),
    updatedAt: new Date(r.updated_at).toISOString(),
  };
}

function mapAnnotation(a: SqliteAnnotation): AnnotationItem {
  return {
    id: a.id,
    userId: a.user_id,
    resourceId: a.resource_id,
    url: a.url,
    exactText: a.exact_text,
    prefixText: a.prefix_text,
    suffixText: a.suffix_text,
    domSelector: a.dom_selector,
    color: (a.color as any) || 'yellow',
    note: a.note,
    createdAt: new Date(a.created_at).toISOString(),
    updatedAt: new Date(a.updated_at).toISOString(),
    deletedAt: a.deleted_at ? new Date(a.deleted_at).toISOString() : null,
  };
}

function safeJsonParse<T>(raw: unknown, fallback: T): T {
  if (typeof raw !== 'string') {
    return (raw as T) ?? fallback;
  }
  if (!raw) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export const desktopRepository: DataRepository = {
  workspaces: {
    list: async (): Promise<WorkspaceItem[]> => {
      const rows = await getDb().workspaces.list();
      return rows.map(mapWorkspace);
    },

    get: async (id: string): Promise<WorkspaceItem> => {
      const row = await getDb().workspaces.get(id);
      if (!row) {
        throw new Error(`Workspace not found: ${id}`);
      }
      return mapWorkspace(row);
    },

    create: async (data: { name: string; slug?: string; icon?: string | null; color?: string | null }): Promise<WorkspaceItem> => {
      const row = await getDb().workspaces.create(data);
      return mapWorkspace(row);
    },

    update: async (
      id: string,
      data: { name?: string; slug?: string; icon?: string | null; color?: string | null }
    ): Promise<WorkspaceItem> => {
      const row = await getDb().workspaces.update(id, data);
      if (!row) {
        throw new Error(`Workspace not found for update: ${id}`);
      }
      return mapWorkspace(row);
    },

    delete: async (id: string): Promise<{ success: boolean }> => {
      const ok = await getDb().workspaces.delete(id);
      return { success: ok };
    },
  },

  nodes: {
    list: async (
      workspaceId: string,
      optionsOrParentNodeId?: string | null | { parentNodeId?: string | null; all?: boolean }
    ): Promise<NodeItem[]> => {
      const allNodes = await getDb().nodes.list(workspaceId);

      let targetParentId: string | null | undefined = undefined;
      let returnAll = false;

      if (typeof optionsOrParentNodeId === 'string') {
        targetParentId = optionsOrParentNodeId;
      } else if (optionsOrParentNodeId && typeof optionsOrParentNodeId === 'object') {
        if (optionsOrParentNodeId.parentNodeId !== undefined) {
          targetParentId = optionsOrParentNodeId.parentNodeId;
        }
        if (optionsOrParentNodeId.all) {
          returnAll = true;
        }
      }

      if (returnAll) {
        return allNodes.map(mapNode);
      }

      if (targetParentId !== undefined) {
        return allNodes.filter((n) => n.parent_node_id === targetParentId).map(mapNode);
      }

      // Default: Root level containers within the workspace
      return allNodes.filter((n) => n.parent_node_id === null).map(mapNode);
    },

    get: async (nodeId: string): Promise<NodeDetailItem> => {
      const detail = await getDb().nodes.get(nodeId);
      if (!detail) {
        throw new Error(`Node not found: ${nodeId}`);
      }
      return mapNodeDetail(detail);
    },

    create: async (
      workspaceId: string,
      data: { name: string; parentNodeId?: string | null; icon?: string | null; color?: string | null }
    ): Promise<NodeItem> => {
      const row = await getDb().nodes.create({
        workspaceId,
        name: data.name,
        parentNodeId: data.parentNodeId ?? null,
        icon: data.icon ?? null,
        color: data.color ?? null,
      });
      return mapNode(row);
    },

    createWithResources: async (
      workspaceId: string,
      data: { name: string; parentNodeId?: string | null; resourceIds: string[] }
    ): Promise<NodeItem> => {
      const db = getDb();
      const nodeRow = await db.nodes.create({
        workspaceId,
        name: data.name,
        parentNodeId: data.parentNodeId ?? null,
      });

      if (data.resourceIds.length > 0) {
        if (db.batch?.move) {
          await db.batch.move({
            resourceIds: data.resourceIds,
            folderIds: [],
            target: { workspaceId, parentNodeId: nodeRow.id },
          });
        } else {
          for (const resId of data.resourceIds) {
            await db.resources.move(resId, workspaceId, nodeRow.id);
          }
        }
      }

      return mapNode(nodeRow);
    },

    update: async (
      nodeId: string,
      data: { name?: string; icon?: string | null; color?: string | null }
    ): Promise<NodeItem> => {
      const row = await getDb().nodes.update(nodeId, data);
      if (!row) {
        throw new Error(`Node not found for update: ${nodeId}`);
      }
      return mapNode(row);
    },

    delete: async (nodeId: string): Promise<{ success: boolean }> => {
      const ok = await getDb().nodes.delete(nodeId);
      return { success: ok };
    },

    move: async (
      nodeId: string,
      data: { workspaceId?: string; parentNodeId: string | null }
    ): Promise<NodeItem> => {
      const row = await getDb().nodes.move(nodeId, data.parentNodeId, data.workspaceId);
      return mapNode(row);
    },

    reorder: async (
      nodeId: string,
      data: { sortOrder: number; rebalance?: Array<{ id: string; sortOrder: number }> }
    ): Promise<NodeItem> => {
      const db = getDb();
      await db.nodes.reorder(nodeId, data.sortOrder);
      if (data.rebalance && data.rebalance.length > 0) {
        for (const item of data.rebalance) {
          await db.nodes.reorder(item.id, item.sortOrder);
        }
      }
      const detail = await db.nodes.get(nodeId);
      if (!detail) {
        throw new Error(`Node not found after reorder: ${nodeId}`);
      }
      return mapNode(detail);
    },
  },

  resources: {
    list: async (params?: {
      workspaceId?: string | null;
      parentNodeId?: string | null;
    }): Promise<ResourceItem[]> => {
      const rows = await getDb().resources.list({
        workspaceId: params?.workspaceId,
        parentNodeId: params?.parentNodeId,
      });
      return rows.map(mapResource);
    },

    get: async (resourceId: string): Promise<ResourceItem> => {
      const row = await getDb().resources.get(resourceId);
      if (!row) {
        throw new Error(`Resource not found: ${resourceId}`);
      }
      return mapResource(row);
    },

    saveUrl: async (data: {
      url: string;
      title?: string;
      description?: string;
      workspaceId?: string | null;
      parentNodeId?: string | null;
    }): Promise<ResourceItem> => {
      const db = getDb();
      const row = await db.resources.saveUrl(data);
      try {
        await db.annotations.linkToResource(data.url, row.id);
      } catch {
        // Safe fallback if linking annotations fails
      }
      return mapResource(row);
    },

    saveText: async (data: {
      title: string;
      content: string;
      description?: string | null;
      workspaceId?: string | null;
      parentNodeId?: string | null;
    }): Promise<ResourceItem> => {
      const row = await getDb().resources.saveText(data);
      return mapResource(row);
    },

    uploadImage: async (formData: FormData, options?: { signal?: AbortSignal }): Promise<ResourceItem> => {
      if (typeof window !== 'undefined' && window.mindSpaceDesktop?.media) {
        const file = formData.get('file');
        if (file && typeof file !== 'string') {
          if (options?.signal?.aborted) {
            throw new DOMException('Upload aborted', 'AbortError');
          }
          const arrayBuffer = await file.arrayBuffer();
          if (options?.signal?.aborted) {
            throw new DOMException('Upload aborted', 'AbortError');
          }
          const title = (formData.get('title') as string) || file.name || 'Image';
          const description = (formData.get('description') as string) || null;
          const workspaceId = (formData.get('workspaceId') as string) || null;
          const parentNodeId = (formData.get('parentNodeId') as string) || null;
          const filename = file instanceof File ? file.name : 'image.png';
          const mimeType = file.type || 'image/png';

          const localRow = await window.mindSpaceDesktop.media.saveImage({
            buffer: arrayBuffer,
            filename,
            mimeType,
            title,
            description,
            workspaceId,
            parentNodeId,
          });

          return mapResource(localRow);
        }
      }

      // Fallback to HTTP upload if media manager is unavailable or missing params
      const createdRemote = await httpRepository.resources.uploadImage(formData, options);

      // Cache the created resource in local SQLite
      try {
        await getDb().seed({
          userId: createdRemote.userId,
          resources: [createdRemote],
        });
      } catch (err) {
        console.warn('[DesktopRepository] Failed to cache uploaded image in SQLite:', err);
      }

      return createdRemote;
    },

    uploadFile: async (formData: FormData, options?: { signal?: AbortSignal }): Promise<ResourceItem> => {
      if (typeof window !== 'undefined' && window.mindSpaceDesktop?.media?.saveFile) {
        const file = formData.get('file');
        if (file && typeof file !== 'string') {
          if (options?.signal?.aborted) {
            throw new DOMException('Upload aborted', 'AbortError');
          }
          const arrayBuffer = await file.arrayBuffer();
          if (options?.signal?.aborted) {
            throw new DOMException('Upload aborted', 'AbortError');
          }
          const title = (formData.get('title') as string) || file.name || 'File';
          const description = (formData.get('description') as string) || null;
          const workspaceId = (formData.get('workspaceId') as string) || null;
          const parentNodeId = (formData.get('parentNodeId') as string) || null;
          const filename = file instanceof File ? file.name : 'file.bin';
          const mimeType = file.type || 'application/octet-stream';

          const localRow = await window.mindSpaceDesktop.media.saveFile({
            buffer: arrayBuffer,
            filename,
            mimeType,
            title,
            description,
            workspaceId,
            parentNodeId,
          });

          return mapResource(localRow);
        }
      }

      // Fallback to HTTP upload if media manager is unavailable or missing params
      const createdRemote = await httpRepository.resources.uploadFile(formData, options);

      // Cache the created resource in local SQLite
      try {
        await getDb().seed({
          userId: createdRemote.userId,
          resources: [createdRemote],
        });
      } catch (err) {
        console.warn('[DesktopRepository] Failed to cache uploaded file in SQLite:', err);
      }

      return createdRemote;
    },

    openInSystemApp: async (objectIdOrResourceId: string): Promise<{ success: boolean; error?: string }> => {
      if (typeof window !== 'undefined' && window.mindSpaceDesktop?.media?.openInSystemApp) {
        return window.mindSpaceDesktop.media.openInSystemApp(objectIdOrResourceId);
      }
      return { success: false, error: 'System app launching is only available in the Desktop App.' };
    },

    update: async (
      resourceId: string,
      data: {
        title?: string;
        description?: string | null;
        content?: string;
        url?: string;
        metadata?: Record<string, unknown>;
      }
    ): Promise<ResourceItem> => {
      const row = await getDb().resources.update(resourceId, data);
      if (!row) {
        throw new Error(`Resource not found for update: ${resourceId}`);
      }
      return mapResource(row);
    },

    delete: async (resourceId: string): Promise<{ success: boolean }> => {
      const ok = await getDb().resources.delete(resourceId);
      return { success: ok };
    },

    move: async (
      resourceId: string,
      data: { workspaceId: string | null; parentNodeId?: string | null }
    ): Promise<ResourceItem> => {
      const row = await getDb().resources.move(resourceId, data.workspaceId, data.parentNodeId ?? null);
      if (!row) {
        throw new Error(`Resource not found for move: ${resourceId}`);
      }
      return mapResource(row);
    },

    reorder: async (
      resourceId: string,
      data: { sortOrder: number; rebalance?: Array<{ id: string; sortOrder: number }> }
    ): Promise<ResourceItem> => {
      const db = getDb();
      await db.resources.reorder(resourceId, data.sortOrder);
      if (data.rebalance && data.rebalance.length > 0) {
        for (const item of data.rebalance) {
          await db.resources.reorder(item.id, item.sortOrder);
        }
      }
      const row = await db.resources.get(resourceId);
      if (!row) {
        throw new Error(`Resource not found after reorder: ${resourceId}`);
      }
      return mapResource(row);
    },
  },

  annotations: {
    listByUrl: async (url: string): Promise<AnnotationItem[]> => {
      const rows = await getDb().annotations.listByUrl(url);
      return rows.map(mapAnnotation);
    },

    listByResource: async (resourceId: string): Promise<AnnotationItem[]> => {
      const rows = await getDb().annotations.listByResource(resourceId);
      return rows.map(mapAnnotation);
    },

    create: async (data: any): Promise<AnnotationItem> => {
      const row = await getDb().annotations.create(data);
      return mapAnnotation(row);
    },

    update: async (id: string, data: any): Promise<AnnotationItem> => {
      const row = await getDb().annotations.update(id, data);
      return mapAnnotation(row);
    },

    delete: async (id: string): Promise<{ success: boolean }> => {
      const success = await getDb().annotations.delete(id);
      return { success };
    },
  },

  batch: {
    move: async (data: {
      resourceIds: string[];
      folderIds: string[];
      target: { workspaceId: string | null; parentNodeId: string | null };
    }): Promise<{ movedResources: number; movedFolders: number }> => {
      const db = getDb();
      if (db.batch?.move) {
        return db.batch.move(data);
      }
      throw new Error('Desktop batch move IPC is unavailable in this app version.');
    },

    delete: async (data: {
      resourceIds: string[];
      folderIds: string[];
    }): Promise<{ deletedResources: number; deletedFolders: number }> => {
      const db = getDb();
      if (db.batch?.delete) {
        return db.batch.delete(data);
      }
      throw new Error('Desktop batch delete IPC is unavailable in this app version.');
    },
  },

  scratchpads: {
    get: async (workspaceId: string): Promise<ScratchpadItem | null> => {
      const db = getDb();
      if (!db.scratchpads) {
        return httpRepository.scratchpads.get(workspaceId);
      }
      const row = await db.scratchpads.get(workspaceId);
      if (!row) return null;
      return {
        id: row.id,
        workspaceId: row.workspace_id,
        userId: row.user_id,
        elements: safeJsonParse<unknown[]>(row.elements, []),
        appState: safeJsonParse<Record<string, unknown>>(row.app_state, {}),
        files: safeJsonParse<Record<string, unknown>>(row.files, {}),
        version: row.version,
        createdAt: row.created_at,
        updatedAt: row.updated_at,
      };
    },

    save: async (
      workspaceId: string,
      data: { elements: unknown[]; appState?: Record<string, unknown>; files?: Record<string, unknown> }
    ): Promise<ScratchpadItem> => {
      const db = getDb();
      if (!db.scratchpads) {
        return httpRepository.scratchpads.save(workspaceId, data);
      }
      const row = await db.scratchpads.save(workspaceId, data);
      return {
        id: row.id,
        workspaceId: row.workspace_id,
        userId: row.user_id,
        elements: safeJsonParse<unknown[]>(row.elements, []),
        appState: safeJsonParse<Record<string, unknown>>(row.app_state, {}),
        files: safeJsonParse<Record<string, unknown>>(row.files, {}),
        version: row.version,
        createdAt: row.created_at,
        updatedAt: row.updated_at,
      };
    },
  },
};
