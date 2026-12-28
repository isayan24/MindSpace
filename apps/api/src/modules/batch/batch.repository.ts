import { prisma } from '@mindspace/db';
import { Prisma } from '@prisma/client';
import { BadRequestError } from '../../core/errors/index.js';
import {
  cleanupObjectKeysAsync,
  deleteOwnedObjectsAndReclaimQuotaTx,
} from '../../core/storage/cascade-cleanup.js';
import { acquireUserAdvisoryLock } from '../auth/access-enforcement.js';
import { upsertSyncTombstonesTx } from '../sync/sync-tombstone.js';

export async function findWorkspaceOwnership(workspaceId: string, userId: string) {
  return prisma.workspace.findFirst({
    where: { id: workspaceId, userId },
  });
}

export async function findNodeOwnership(nodeId: string, userId: string) {
  return prisma.node.findFirst({
    where: { id: nodeId, userId },
  });
}

export async function getDescendantNodeIds(
  userId: string,
  folderIds: string[],
  client: Prisma.TransactionClient | typeof prisma = prisma,
): Promise<string[]> {
  if (folderIds.length === 0) return [];
  const rows = await client.$queryRaw<{ id: string }[]>`
    WITH RECURSIVE subtree AS (
      SELECT id, "parentNodeId", ARRAY[id] AS path, 0 AS depth
      FROM nodes
      WHERE id IN (${Prisma.join(folderIds)}) AND "userId" = ${userId}
      UNION ALL
      SELECT n.id, n."parentNodeId", s.path || n.id, s.depth + 1
      FROM nodes n
      JOIN subtree s ON n."parentNodeId" = s.id
      WHERE n."userId" = ${userId}
        AND s.depth < 64
        AND NOT (n.id = ANY(s.path))
    )
    SELECT DISTINCT id FROM subtree;
  `;
  return rows.map((r) => r.id);
}

export async function executeBatchMove(
  userId: string,
  resourceIds: string[],
  folderIds: string[],
  target: { workspaceId: string | null; parentNodeId: string | null }
) {
  return prisma.$transaction(async (tx) => {
    let movedResources = 0;
    let movedFolders = 0;

    if (folderIds.length > 0 || target.parentNodeId) {
      // Serialize hierarchy moves per user to prevent concurrent A->B / B->A cycles
      await acquireUserAdvisoryLock(tx, 'workspace', userId);
    }

    if (target.parentNodeId) {
      if (!target.workspaceId) {
        throw new BadRequestError('Target workspace is required when moving into a folder');
      }
      const targetParent = await tx.node.findFirst({
        where: { id: target.parentNodeId, userId },
        select: { id: true, workspaceId: true },
      });
      if (!targetParent) {
        throw new BadRequestError('Target parent folder not found');
      }
      if (targetParent.workspaceId !== target.workspaceId) {
        throw new BadRequestError('Target parent folder does not belong to the target workspace');
      }
      if (folderIds.length > 0) {
        if (folderIds.includes(target.parentNodeId)) {
          throw new BadRequestError('A folder cannot be moved into itself');
        }
        const descendantIds = await getDescendantNodeIds(userId, folderIds, tx);
        if (descendantIds.includes(target.parentNodeId)) {
          throw new BadRequestError('Cannot move a folder into one of its own sub-folders');
        }
      }
    }

    if (resourceIds.length > 0) {
      const res = await tx.resource.updateMany({
        where: {
          id: { in: resourceIds },
          userId,
        },
        data: {
          workspaceId: target.workspaceId,
          parentNodeId: target.parentNodeId,
        },
      });
      movedResources = res.count;
    }

    if (folderIds.length > 0) {
      if (!target.workspaceId) {
        throw new BadRequestError('Folders cannot be moved to Unorganized');
      }

      const ownedFolders = await tx.node.findMany({
        where: { id: { in: folderIds }, userId },
        select: { id: true, workspaceId: true },
      });
      const ownedFolderIds = ownedFolders.map((f) => f.id);
      const crossWorkspaceIds = ownedFolders
        .filter((f) => f.workspaceId !== target.workspaceId)
        .map((f) => f.id);

      if (crossWorkspaceIds.length > 0) {
        await tx.$executeRaw`
          WITH RECURSIVE subtree AS (
            SELECT id, ARRAY[id] AS path, 0 AS depth
            FROM nodes
            WHERE id IN (${Prisma.join(crossWorkspaceIds)}) AND "userId" = ${userId}
            UNION ALL
            SELECT n.id, s.path || n.id, s.depth + 1
            FROM nodes n
            JOIN subtree s ON n."parentNodeId" = s.id
            WHERE n."userId" = ${userId}
              AND s.depth < 64
              AND NOT (n.id = ANY(s.path))
          )
          UPDATE nodes SET "workspaceId" = ${target.workspaceId}, "updatedAt" = NOW()
          WHERE "userId" = ${userId} AND id IN (SELECT id FROM subtree);
        `;

        await tx.$executeRaw`
          WITH RECURSIVE subtree AS (
            SELECT id, ARRAY[id] AS path, 0 AS depth
            FROM nodes
            WHERE id IN (${Prisma.join(crossWorkspaceIds)}) AND "userId" = ${userId}
            UNION ALL
            SELECT n.id, s.path || n.id, s.depth + 1
            FROM nodes n
            JOIN subtree s ON n."parentNodeId" = s.id
            WHERE n."userId" = ${userId}
              AND s.depth < 64
              AND NOT (n.id = ANY(s.path))
          )
          UPDATE resources SET "workspaceId" = ${target.workspaceId}, "updatedAt" = NOW()
          WHERE "userId" = ${userId} AND "parentNodeId" IN (SELECT id FROM subtree);
        `;
      }

      if (ownedFolderIds.length > 0) {
        const res = await tx.node.updateMany({
          where: { id: { in: ownedFolderIds }, userId },
          data: {
            workspaceId: target.workspaceId,
            parentNodeId: target.parentNodeId,
          },
        });
        movedFolders = res.count;
      }
    }

    return { movedResources, movedFolders };
  });
}

export async function executeBatchDelete(
  userId: string,
  resourceIds: string[],
  folderIds: string[]
) {
  const { deletedResources, deletedFolders, objectKeysToDelete } = await prisma.$transaction(
    async (tx) => {
      // Serialize with concurrent move operations so children cannot move into a deleting folder
      // between snapshot and ON DELETE CASCADE (strict lock order: workspace -> storage).
      await acquireUserAdvisoryLock(tx, 'workspace', userId);
      let allNodeIdsToDelete: string[] = [];
      if (folderIds.length > 0) {
        allNodeIdsToDelete = await getDescendantNodeIds(userId, folderIds, tx);
      }

      const resourcesToDelete =
        resourceIds.length > 0 || allNodeIdsToDelete.length > 0
          ? await tx.resource.findMany({
              where: {
                userId,
                OR: [
                  ...(resourceIds.length > 0 ? [{ id: { in: resourceIds } }] : []),
                  ...(allNodeIdsToDelete.length > 0
                    ? [{ parentNodeId: { in: allNodeIdsToDelete } }]
                    : []),
                ],
              },
              select: { id: true, objectId: true },
            })
          : [];

      const ownedResourceIds = resourcesToDelete.map((r) => r.id);
      const objectIdsToDelete = resourcesToDelete
        .map((r) => r.objectId)
        .filter((id): id is string => Boolean(id));

      let actualDeletedResources = 0;
      if (ownedResourceIds.length > 0) {
        await upsertSyncTombstonesTx(
          tx,
          userId,
          ownedResourceIds.map((id) => ({ entityType: 'resource' as const, entityId: id })),
        );

        const delRes = await tx.resource.deleteMany({
          where: { id: { in: ownedResourceIds }, userId },
        });
        actualDeletedResources = delRes.count;
      }

      let actualDeletedFolders = 0;
      if (allNodeIdsToDelete.length > 0) {
        await upsertSyncTombstonesTx(
          tx,
          userId,
          allNodeIdsToDelete.map((id) => ({ entityType: 'node' as const, entityId: id })),
        );

        const delNodes = await tx.node.deleteMany({
          where: { id: { in: allNodeIdsToDelete }, userId },
        });
        actualDeletedFolders = delNodes.count;
      }

      const objectKeysToDelete = await deleteOwnedObjectsAndReclaimQuotaTx(
        tx,
        userId,
        objectIdsToDelete,
      );

      return {
        deletedResources: actualDeletedResources,
        deletedFolders: actualDeletedFolders,
        objectKeysToDelete,
      };
    },
  );

  cleanupObjectKeysAsync(objectKeysToDelete);
  return { deletedResources, deletedFolders };
}
