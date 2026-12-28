import { NotFoundError } from '../../core/errors/index.js';
import { prisma } from '@mindspace/db';
import { acquireUserAdvisoryLock } from '../auth/access-enforcement.js';
import {
  cleanupObjectKeysAsync,
  deleteOwnedObjectsAndReclaimQuotaTx,
} from '../../core/storage/cascade-cleanup.js';
import { upsertSyncTombstonesTx } from '../sync/sync-tombstone.js';

export async function findWorkspacesByUserId(userId: string) {
  return prisma.workspace.findMany({
    where: { userId },
    orderBy: { createdAt: 'desc' },
    include: {
      _count: {
        select: {
          resources: true,
          nodes: true,
        },
      },
    },
  });
}

export async function findWorkspaceById(userId: string, workspaceId: string) {
  return prisma.workspace.findFirst({
    where: { id: workspaceId, userId },
    include: {
      _count: {
        select: {
          resources: true,
          nodes: true,
        },
      },
    },
  });
}

export async function findWorkspaceBySlug(userId: string, slug: string) {
  return prisma.workspace.findUnique({
    where: { userId_slug: { userId, slug } },
  });
}

export async function createWorkspaceRecord(
  userId: string,
  data: { name: string; slug: string; icon?: string | null; color?: string | null },
) {
  return prisma.workspace.create({
    data: {
      userId,
      name: data.name,
      slug: data.slug,
      ...(data.icon !== undefined ? { icon: data.icon } : {}),
      ...(data.color !== undefined ? { color: data.color } : {}),
    },
    include: {
      _count: {
        select: {
          resources: true,
          nodes: true,
        },
      },
    },
  });
}

export async function updateWorkspaceRecord(
  workspaceId: string,
  data: { name?: string; slug?: string; icon?: string | null; color?: string | null },
) {
  return prisma.workspace.update({
    where: { id: workspaceId },
    data: {
      ...(data.name !== undefined ? { name: data.name } : {}),
      ...(data.slug !== undefined ? { slug: data.slug } : {}),
      ...(data.icon !== undefined ? { icon: data.icon } : {}),
      ...(data.color !== undefined ? { color: data.color } : {}),
    },
    include: {
      _count: {
        select: {
          resources: true,
          nodes: true,
        },
      },
    },
  });
}

export async function deleteWorkspaceRecord(workspaceId: string, userId?: string) {
  const { deleted, objectKeys } = await prisma.$transaction(async (tx) => {
    const ws = await tx.workspace.findUnique({ where: { id: workspaceId }, select: { userId: true } });
    const targetUserId = userId || ws?.userId;
    let objectKeys: string[] = [];
    let objectIds: string[] = [];

    if (targetUserId) {
      // Serialize with concurrent move operations so children cannot move into this workspace
      // between snapshot and ON DELETE CASCADE (strict lock order: workspace -> storage).
      await acquireUserAdvisoryLock(tx, 'workspace', targetUserId);
      const [childNodes, childResources, scratchpad] = await Promise.all([
        tx.node.findMany({ where: { workspaceId, userId: targetUserId }, select: { id: true } }),
        tx.resource.findMany({
          where: { workspaceId, userId: targetUserId },
          select: { id: true, objectId: true },
        }),
        tx.scratchpad.findFirst({
          where: { workspaceId, userId: targetUserId },
          select: { id: true },
        }),
      ]);

      await upsertSyncTombstonesTx(tx, targetUserId, [
        { entityType: 'workspace', entityId: workspaceId },
        ...childNodes.map((n) => ({ entityType: 'node' as const, entityId: n.id })),
        ...childResources.map((r) => ({ entityType: 'resource' as const, entityId: r.id })),
        ...(scratchpad
          ? [{ entityType: 'scratchpad' as const, entityId: scratchpad.id }]
          : []),
      ]);

      objectIds = childResources.map((r) => r.objectId).filter((id): id is string => Boolean(id));
    }

    // Delete workspace FIRST so Postgres ON DELETE CASCADE removes child resources
    // before deleteOwnedObjectsAndReclaimQuotaTx checks for surviving references.
    const existingRow = await tx.workspace.findFirst({
      where: targetUserId ? { id: workspaceId, userId: targetUserId } : { id: workspaceId },
    });
    if (!existingRow) {
      throw new NotFoundError('Workspace not found', 'WORKSPACE_NOT_FOUND');
    }
    const delResult = await tx.workspace.deleteMany({
      where: targetUserId ? { id: workspaceId, userId: targetUserId } : { id: workspaceId },
    });
    if (delResult.count === 0) {
      throw new NotFoundError('Workspace not found', 'WORKSPACE_NOT_FOUND');
    }
    const deleted = existingRow;

    if (targetUserId && objectIds.length > 0) {
      objectKeys = await deleteOwnedObjectsAndReclaimQuotaTx(tx, targetUserId, objectIds);
    }

    return { deleted, objectKeys };
  });

  cleanupObjectKeysAsync(objectKeys);
  return deleted;
}

export async function findScratchpadByWorkspaceId(userId: string, workspaceId: string) {
  return prisma.scratchpad.findFirst({
    where: { workspaceId, userId },
  });
}

export async function upsertScratchpadRecord(
  userId: string,
  workspaceId: string,
  data: { elements: any; appState?: any; files?: any; version?: number }
) {
  return prisma.scratchpad.upsert({
    where: { workspaceId },
    create: {
      userId,
      workspaceId,
      elements: data.elements ?? [],
      appState: data.appState ?? {},
      files: data.files ?? {},
      version: data.version ?? 1,
    },
    update: {
      elements: data.elements ?? [],
      appState: data.appState ?? {},
      files: data.files ?? {},
      version: { increment: 1 },
    },
  });
}
