import type {
  CreateNodeInput,
  UpdateNodeInput,
  MoveNodeInput,
  ReorderNodeInput,
  CreateNodeWithResourcesInput,
} from '@mindspace/validation';
import { NotFoundError, BadRequestError } from '../../core/errors/index.js';
import * as repo from './nodes.repository.js';

export async function listNodes(
  userId: string,
  workspaceId: string,
  parentNodeId?: string | null,
  all?: boolean,
) {
  const workspace = await repo.findWorkspaceOwnership(workspaceId, userId);
  if (!workspace) {
    throw new NotFoundError('Workspace not found', 'WORKSPACE_NOT_FOUND');
  }

  const where: {
    userId: string;
    workspaceId: string;
    parentNodeId?: string | null;
  } = {
    userId,
    workspaceId,
  };

  if (!all) {
    where.parentNodeId = parentNodeId ?? null;
  }

  return repo.findNodesList(where);
}

export async function getNodeWithAncestors(userId: string, nodeId: string) {
  const node = await repo.findNodeDetail(userId, nodeId);
  if (!node) {
    throw new NotFoundError('Container not found', 'NODE_NOT_FOUND');
  }

  const ancestors = await repo.findNodeAncestors(userId, nodeId);
  return {
    ...node,
    ancestors,
  };
}

export async function createNode(
  userId: string,
  workspaceId: string,
  input: CreateNodeInput,
) {
  const workspace = await repo.findWorkspaceOwnership(workspaceId, userId);
  if (!workspace) {
    throw new NotFoundError('Workspace not found', 'WORKSPACE_NOT_FOUND');
  }

  if (input.parentNodeId) {
    const parentNode = await repo.findParentInWorkspace(userId, workspaceId, input.parentNodeId);
    if (!parentNode) {
      throw new BadRequestError('Parent container not found in this workspace');
    }
  }

  return repo.createNodeRecord({
    userId,
    workspaceId,
    parentNodeId: input.parentNodeId ?? null,
    name: input.name,
    nodeType: input.nodeType,
    icon: input.icon,
    color: input.color,
  });
}

export async function updateNode(userId: string, nodeId: string, input: UpdateNodeInput) {
  const existing = await repo.findNodeBasic(userId, nodeId);
  if (!existing) {
    throw new NotFoundError('Container not found', 'NODE_NOT_FOUND');
  }

  return repo.updateNodeRecord(nodeId, {
    name: input.name,
    icon: input.icon,
    color: input.color,
  });
}

export async function deleteNode(userId: string, nodeId: string) {
  const existing = await repo.findNodeBasic(userId, nodeId);
  if (!existing) {
    throw new NotFoundError('Container not found', 'NODE_NOT_FOUND');
  }

  await repo.deleteNodeRecord(nodeId, userId);
  return { success: true };
}

export async function moveNode(userId: string, nodeId: string, input: MoveNodeInput) {
  const node = await repo.findNodeBasic(userId, nodeId);
  if (!node) {
    throw new NotFoundError('Container not found', 'NODE_NOT_FOUND');
  }

  const targetWorkspaceId = input.workspaceId || node.workspaceId;

  // Verify target workspace ownership
  const targetWorkspace = await repo.findWorkspaceOwnership(targetWorkspaceId, userId);
  if (!targetWorkspace) {
    throw new BadRequestError('Target workspace not found');
  }

  if (input.parentNodeId) {
    // 1. Cannot be own parent
    if (input.parentNodeId === nodeId) {
      throw new BadRequestError('A container cannot be moved into itself');
    }

    // 2. Verify target parent exists, belongs to user, and is inside targetWorkspaceId
    const targetParent = await repo.findNodeBasic(userId, input.parentNodeId);
    if (!targetParent) {
      throw new BadRequestError('Target parent container not found');
    }
    if (targetParent.workspaceId !== targetWorkspaceId) {
      throw new BadRequestError('Target parent container does not belong to the target workspace');
    }

    // 3. Cycle prevention: target parent must not be inside nodeId's subtree
    const isDescendant = await repo.checkIsDescendant(userId, nodeId, input.parentNodeId);
    if (isDescendant.length > 0) {
      throw new BadRequestError('Cannot move a container into its own descendant');
    }
  }

  const isCrossWorkspace = targetWorkspaceId !== node.workspaceId;
  return repo.executeNodeMoveTransaction(
    userId,
    nodeId,
    targetWorkspaceId,
    input.parentNodeId ?? null,
    isCrossWorkspace,
  );
}

export async function reorderNode(
  userId: string,
  nodeId: string,
  input: ReorderNodeInput,
) {
  const node = await repo.findNodeBasic(userId, nodeId);
  if (!node) {
    throw new NotFoundError('Container not found', 'NODE_NOT_FOUND');
  }

  if (input.rebalance && input.rebalance.length > 0) {
    await repo.batchUpdateNodeSortOrders(userId, input.rebalance);
  }

  return repo.reorderNodeRecord(nodeId, input.sortOrder);
}

export async function createNodeWithResources(
  userId: string,
  workspaceId: string,
  input: CreateNodeWithResourcesInput,
) {
  const workspace = await repo.findWorkspaceOwnership(workspaceId, userId);
  if (!workspace) {
    throw new NotFoundError('Workspace not found', 'WORKSPACE_NOT_FOUND');
  }

  if (input.parentNodeId) {
    const parent = await repo.findNodeBasic(userId, input.parentNodeId);
    if (!parent || parent.workspaceId !== workspaceId) {
      throw new BadRequestError('Parent container does not exist or does not belong to this workspace');
    }
  }

  return repo.createNodeWithResources(userId, workspaceId, input);
}

