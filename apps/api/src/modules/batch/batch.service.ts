import { BadRequestError } from '../../core/errors/index.js';
import type { BatchMoveInput, BatchDeleteInput } from '@mindspace/validation';
import * as repo from './batch.repository.js';

export async function batchMove(userId: string, input: BatchMoveInput) {
  const { resourceIds, folderIds, target } = input;

  if (resourceIds.length === 0 && folderIds.length === 0) {
    throw new BadRequestError('At least one resource or folder must be provided');
  }

  // 1. If moving folders, validate that a target workspace is specified
  if (folderIds.length > 0) {
    if (!target.workspaceId) {
      throw new BadRequestError('Folders cannot be moved to Unorganized');
    }
  }

  // 2. Validate target workspace if specified
  if (target.workspaceId) {
    const workspace = await repo.findWorkspaceOwnership(target.workspaceId, userId);
    if (!workspace) {
      throw new BadRequestError('Target workspace not found');
    }
  }

  // 3. Validate target parent node if specified
  if (target.parentNodeId) {
    if (!target.workspaceId) {
      throw new BadRequestError('Target workspace is required when moving into a folder');
    }

    const targetParent = await repo.findNodeOwnership(target.parentNodeId, userId);
    if (!targetParent) {
      throw new BadRequestError('Target parent folder not found');
    }

    if (targetParent.workspaceId !== target.workspaceId) {
      throw new BadRequestError('Target parent folder does not belong to the target workspace');
    }

    if (folderIds.length > 0) {
      // Direct self-parent check (full descendant cycle check runs inside executeBatchMove tx under advisory lock)
      if (folderIds.includes(target.parentNodeId)) {
        throw new BadRequestError('A folder cannot be moved into itself');
      }
    }
  }

  return repo.executeBatchMove(userId, resourceIds, folderIds, target);
}

export async function batchDelete(userId: string, input: BatchDeleteInput) {
  const { resourceIds, folderIds } = input;

  if (resourceIds.length === 0 && folderIds.length === 0) {
    throw new BadRequestError('At least one resource or folder must be provided');
  }

  return repo.executeBatchDelete(userId, resourceIds, folderIds);
}
