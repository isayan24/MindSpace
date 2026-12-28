import { BadRequestError } from '../../../core/errors/index.js';
import * as repo from '../resources.repository.js';

export async function validateSaveLocation(
  userId: string,
  workspaceId?: string | null,
  parentNodeId?: string | null,
): Promise<{ resolvedWorkspaceId: string | null; resolvedParentNodeId: string | null }> {
  let resolvedWorkspaceId = workspaceId ?? null;

  if (parentNodeId) {
    const parentNode = await repo.findNodeForUser(parentNodeId, userId);
    if (!parentNode) {
      throw new BadRequestError('Destination folder does not exist or you do not have access.');
    }
    if (resolvedWorkspaceId && parentNode.workspaceId !== resolvedWorkspaceId) {
      throw new BadRequestError('Destination folder does not belong to the selected workspace.');
    }
    resolvedWorkspaceId = parentNode.workspaceId;
  }

  if (resolvedWorkspaceId) {
    const workspace = await repo.findWorkspaceForUser(resolvedWorkspaceId, userId);
    if (!workspace) {
      throw new BadRequestError('Destination workspace does not exist or you do not have access.');
    }
  }

  return {
    resolvedWorkspaceId,
    resolvedParentNodeId: parentNodeId ?? null,
  };
}
