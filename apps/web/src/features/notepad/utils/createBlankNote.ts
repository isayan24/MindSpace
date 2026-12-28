import type { QueryClient } from '@tanstack/react-query';
import { api, type ResourceItem } from '../../../lib/api';
import { EMPTY_NOTE_DOC, serializeNoteDocument } from './noteDocument';

export interface CreateBlankNoteParams {
  workspaceId?: string | null;
  parentNodeId?: string | null;
  title?: string;
}

/**
 * Immediately creates a blank `TEXT` note formatted as canonical Tiptap JSON
 * so clicking "New Note" can jump straight into the live Notepad without a modal.
 */
export async function createBlankNote(
  params: CreateBlankNoteParams,
  queryClient: QueryClient
): Promise<ResourceItem> {
  const created = await api.resources.saveText({
    title: params.title?.trim() || 'Untitled Note',
    content: serializeNoteDocument(EMPTY_NOTE_DOC),
    workspaceId: params.workspaceId ?? null,
    parentNodeId: params.parentNodeId ?? null,
  });

  queryClient.setQueryData(['resource', created.id], created);
  await queryClient.invalidateQueries({ queryKey: ['resources'] });
  if (params.workspaceId) {
    queryClient.invalidateQueries({ queryKey: ['nodes', params.workspaceId] });
    queryClient.invalidateQueries({ queryKey: ['workspaces'] });
  }

  return created;
}

/**
 * Resolves the route path for opening a newly created note inside its target folder/workspace.
 */
export function getNoteRouteTarget(params: {
  resourceId: string;
  workspaceId?: string | null;
  parentNodeId?: string | null;
}): { to: string; params?: Record<string, string>; search: { preview: string } } {
  const { resourceId, workspaceId, parentNodeId } = params;

  if (workspaceId && parentNodeId) {
    return {
      to: '/workspaces/$workspaceId/nodes/$nodeId',
      params: { workspaceId, nodeId: parentNodeId },
      search: { preview: resourceId },
    };
  }

  if (workspaceId) {
    return {
      to: '/workspaces/$workspaceId',
      params: { workspaceId },
      search: { preview: resourceId },
    };
  }

  return {
    to: '/unorganized',
    search: { preview: resourceId },
  };
}
