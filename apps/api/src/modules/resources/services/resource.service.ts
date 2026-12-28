import type {
  ListResourcesQueryInput,
  UpdateResourceInput,
  MoveResourceInput,
  ReorderResourceInput,
} from '@mindspace/validation';
import { prisma } from '@mindspace/db';
import { NotFoundError, BadRequestError } from '../../../core/errors/index.js';
import { getObjectStream } from '../../../core/storage/s3.js';
import {
  cleanupObjectKeysAsync,
  deleteOwnedObjectsAndReclaimQuotaTx,
} from '../../../core/storage/cascade-cleanup.js';
import { upsertSyncTombstonesTx } from '../../sync/sync-tombstone.js';
import { normalizeUrl } from '../metadata.js';
import * as repo from '../resources.repository.js';

export async function listResources(userId: string, filter: ListResourcesQueryInput) {
  if (filter.workspaceId) {
    const workspace = await repo.findWorkspaceForUser(filter.workspaceId, userId);
    if (!workspace) {
      throw new NotFoundError('Target workspace or container not found', 'LOCATION_NOT_FOUND');
    }
  }

  if (filter.parentNodeId) {
    const parentNode = await repo.findNodeForUser(filter.parentNodeId, userId);
    if (!parentNode) {
      throw new NotFoundError('Target workspace or container not found', 'LOCATION_NOT_FOUND');
    }
  }

  const resolvedParentNodeId =
    filter.parentNodeId !== undefined
      ? filter.parentNodeId
      : filter.workspaceId !== undefined
      ? null
      : undefined;

  return repo.findResourcesList({
    userId,
    ...(filter.workspaceId !== undefined ? { workspaceId: filter.workspaceId } : {}),
    ...(resolvedParentNodeId !== undefined ? { parentNodeId: resolvedParentNodeId } : {}),
  });
}

export async function getResourceById(userId: string, resourceId: string) {
  const resource = await repo.findResourceDetail(userId, resourceId);
  if (!resource) {
    throw new NotFoundError('Resource not found', 'RESOURCE_NOT_FOUND');
  }
  return {
    ...resource,
    object: resource.object
      ? {
          ...resource.object,
          size: Number(resource.object.sizeBytes),
          sizeBytes: Number(resource.object.sizeBytes),
        }
      : null,
  };
}

export async function updateResource(
  userId: string,
  resourceId: string,
  input: UpdateResourceInput,
) {
  const existing = await repo.findResourceBasic(userId, resourceId);
  if (!existing) {
    throw new NotFoundError('Resource not found', 'RESOURCE_NOT_FOUND');
  }

  let normalizedUrl: string | undefined;
  let domain: string | undefined;
  if (input.url) {
    const norm = normalizeUrl(input.url);
    normalizedUrl = norm.normalizedUrl;
    domain = norm.domain;
  }

  let mergedMetadata: Record<string, unknown> | undefined;
  if (input.metadata !== undefined) {
    const existingMeta =
      existing.metadata && typeof existing.metadata === 'object'
        ? (existing.metadata as Record<string, unknown>)
        : {};
    mergedMetadata = {
      ...existingMeta,
      ...input.metadata,
    };
  }

  return repo.updateResourceRecord(resourceId, {
    ...(input.title !== undefined ? { title: input.title } : {}),
    ...(input.description !== undefined ? { description: input.description } : {}),
    ...(input.content !== undefined ? { textContent: input.content } : {}),
    ...(normalizedUrl !== undefined ? { url: normalizedUrl } : {}),
    ...(domain !== undefined ? { domain } : {}),
    ...(mergedMetadata !== undefined ? { metadata: mergedMetadata as any } : {}),
  });
}

export async function deleteResource(userId: string, resourceId: string) {
  const existing = await repo.findResourceBasic(userId, resourceId);
  if (!existing) {
    throw new NotFoundError('Resource not found', 'RESOURCE_NOT_FOUND');
  }

  const objectKeys = await prisma.$transaction(async (tx) => {
    const delResult = await tx.resource.deleteMany({
      where: { id: resourceId, userId },
    });
    if (delResult.count === 0) {
      return [];
    }
    await upsertSyncTombstonesTx(tx, userId, [
      { entityType: 'resource', entityId: resourceId },
    ]);
    if (existing.objectId) {
      return deleteOwnedObjectsAndReclaimQuotaTx(tx, userId, [existing.objectId]);
    }
    return [];
  });

  cleanupObjectKeysAsync(objectKeys);
  return { success: true };
}

export async function getResourceFileStream(userId: string, resourceId: string) {
  const resource = await repo.findResourceBasic(userId, resourceId);
  if (!resource) {
    throw new NotFoundError('Resource not found', 'RESOURCE_NOT_FOUND');
  }

  if (!resource.object || resource.object.userId !== userId) {
    throw new BadRequestError('Resource has no associated file.', 'NO_FILE_ASSOCIATED');
  }

  const fileData = await getObjectStream(resource.object.objectKey);
  return {
    ...fileData,
    filename: resource.object.originalFilename,
    mimeType: resource.object.mimeType,
  };
}

export async function moveResource(
  userId: string,
  resourceId: string,
  input: MoveResourceInput,
) {
  const resource = await repo.findResourceBasic(userId, resourceId);
  if (!resource) {
    throw new NotFoundError('Resource not found', 'RESOURCE_NOT_FOUND');
  }

  if (input.workspaceId) {
    const targetWorkspace = await repo.findWorkspaceForUser(input.workspaceId, userId);
    if (!targetWorkspace) {
      throw new BadRequestError('Destination workspace does not exist or you do not have access.');
    }

    if (input.parentNodeId) {
      const targetNode = await repo.findNodeForUser(input.parentNodeId, userId);
      if (!targetNode) {
        throw new BadRequestError('Destination folder does not exist or you do not have access.');
      }
      if (targetNode.workspaceId !== input.workspaceId) {
        throw new BadRequestError('Destination folder does not belong to the destination workspace.');
      }
    }
  }

  return repo.updateResourceRecord(resourceId, {
    workspaceId: input.workspaceId ?? null,
    parentNodeId: input.workspaceId ? (input.parentNodeId ?? null) : null,
  });
}

export async function reorderResource(
  userId: string,
  resourceId: string,
  input: ReorderResourceInput,
) {
  const resource = await repo.findResourceBasic(userId, resourceId);
  if (!resource) {
    throw new NotFoundError('Resource not found', 'RESOURCE_NOT_FOUND');
  }

  if (input.rebalance && input.rebalance.length > 0) {
    await repo.batchUpdateResourceSortOrders(userId, input.rebalance);
  }

  return repo.reorderResourceRecord(resourceId, input.sortOrder);
}
