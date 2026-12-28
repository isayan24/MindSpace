import { BadRequestError, NotFoundError } from '../../core/errors/index.js';
import { prisma } from '@mindspace/db';
import { Prisma } from '@prisma/client';
import type { NodeTypeValue } from '@mindspace/shared';
import { acquireUserAdvisoryLock } from '../auth/access-enforcement.js';
import {
  cleanupObjectKeysAsync,
  deleteOwnedObjectsAndReclaimQuotaTx,
} from '../../core/storage/cascade-cleanup.js';
import { upsertSyncTombstonesTx } from '../sync/sync-tombstone.js';

export interface BreadcrumbAncestor {
  id: string;
  name: string;
}

export async function findWorkspaceOwnership(workspaceId: string, userId: string) {
  return prisma.workspace.findFirst({
    where: { id: workspaceId, userId },
  });
}

export async function findNodesList(where: {
  userId: string;
  workspaceId: string;
  parentNodeId?: string | null;
}) {
  return prisma.node.findMany({
    where,
    orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }],
    include: {
      _count: {
        select: {
          children: true,
          resources: true,
        },
      },
    },
  });
}

export async function findNodeDetail(userId: string, nodeId: string) {
  return prisma.node.findFirst({
    where: { id: nodeId, userId },
    include: {
      workspace: {
        select: {
          id: true,
          name: true,
          slug: true,
        },
      },
      children: {
        orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }],
        include: {
          _count: {
            select: {
              children: true,
              resources: true,
            },
          },
        },
      },
      _count: {
        select: {
          children: true,
          resources: true,
        },
      },
    },
  });
}

export async function findNodeAncestors(userId: string, nodeId: string) {
  return prisma.$queryRaw<BreadcrumbAncestor[]>`
    WITH RECURSIVE ancestor_tree AS (
      SELECT id, name, "parentNodeId", ARRAY[id] AS path, 0 AS depth
      FROM nodes
      WHERE id = ${nodeId} AND "userId" = ${userId}
      UNION ALL
      SELECT n.id, n.name, n."parentNodeId", at.path || n.id, at.depth + 1
      FROM nodes n
      JOIN ancestor_tree at ON n.id = at."parentNodeId"
      WHERE n."userId" = ${userId}
        AND at.depth < 64
        AND NOT (n.id = ANY(at.path))
    )
    SELECT id, name
    FROM ancestor_tree
    WHERE id != ${nodeId}
    ORDER BY depth DESC;
  `;
}

export async function findNodeBasic(userId: string, nodeId: string) {
  return prisma.node.findFirst({
    where: { id: nodeId, userId },
  });
}

export async function findParentInWorkspace(userId: string, workspaceId: string, parentNodeId: string) {
  return prisma.node.findFirst({
    where: { id: parentNodeId, userId, workspaceId },
  });
}

export async function createNodeRecord(data: {
  userId: string;
  workspaceId: string;
  parentNodeId: string | null;
  name: string;
  nodeType: NodeTypeValue;
  icon?: string | null;
  color?: string | null;
}) {
  return prisma.node.create({
    data,
    include: {
      _count: {
        select: {
          children: true,
          resources: true,
        },
      },
    },
  });
}

export async function updateNodeRecord(
  nodeId: string,
  data: { name?: string; icon?: string | null; color?: string | null },
) {
  return prisma.node.update({
    where: { id: nodeId },
    data: {
      ...(data.name !== undefined ? { name: data.name } : {}),
      ...(data.icon !== undefined ? { icon: data.icon } : {}),
      ...(data.color !== undefined ? { color: data.color } : {}),
    },
    include: {
      _count: {
        select: {
          children: true,
          resources: true,
        },
      },
    },
  });
}

export async function deleteNodeRecord(nodeId: string, userId?: string) {
  const { deleted, objectKeys } = await prisma.$transaction(async (tx) => {
    const node = await tx.node.findUnique({ where: { id: nodeId }, select: { userId: true } });
    const targetUserId = userId || node?.userId;
    let objectKeys: string[] = [];
    let objectIds: string[] = [];

    if (targetUserId) {
      // Serialize with concurrent move operations so children cannot move into this subtree
      // between snapshot and ON DELETE CASCADE (strict lock order: workspace -> storage).
      await acquireUserAdvisoryLock(tx, 'workspace', targetUserId);
      const subtreeRows = await tx.$queryRaw<{ id: string }[]>`
        WITH RECURSIVE subtree AS (
          SELECT id, ARRAY[id] AS path, 0 AS depth
          FROM nodes
          WHERE id = ${nodeId} AND "userId" = ${targetUserId}
          UNION ALL
          SELECT n.id, s.path || n.id, s.depth + 1
          FROM nodes n
          JOIN subtree s ON n."parentNodeId" = s.id
          WHERE n."userId" = ${targetUserId}
            AND s.depth < 64
            AND NOT (n.id = ANY(s.path))
        )
        SELECT DISTINCT id FROM subtree;
      `;
      const subtreeIds = subtreeRows.map((r) => r.id);
      if (subtreeIds.length > 0) {
        const childResources = await tx.resource.findMany({
          where: { userId: targetUserId, parentNodeId: { in: subtreeIds } },
          select: { id: true, objectId: true },
        });
        await upsertSyncTombstonesTx(tx, targetUserId, [
          ...subtreeIds.map((id) => ({ entityType: 'node' as const, entityId: id })),
          ...childResources.map((r) => ({ entityType: 'resource' as const, entityId: r.id })),
        ]);
        objectIds = childResources.map((r) => r.objectId).filter((id): id is string => Boolean(id));
      }
    }

    // Delete node FIRST so Postgres ON DELETE CASCADE removes child resources
    // before deleteOwnedObjectsAndReclaimQuotaTx checks for surviving references.
    const existingRow = await tx.node.findFirst({
      where: targetUserId ? { id: nodeId, userId: targetUserId } : { id: nodeId },
    });
    if (!existingRow) {
      throw new NotFoundError('Container not found', 'NODE_NOT_FOUND');
    }
    const delResult = await tx.node.deleteMany({
      where: targetUserId ? { id: nodeId, userId: targetUserId } : { id: nodeId },
    });
    if (delResult.count === 0) {
      throw new NotFoundError('Container not found', 'NODE_NOT_FOUND');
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

export async function checkIsDescendant(userId: string, nodeId: string, targetParentId: string) {
  return prisma.$queryRaw<{ id: string }[]>`
    WITH RECURSIVE subtree AS (
      SELECT id, "parentNodeId", ARRAY[id] AS path, 0 AS depth
      FROM nodes
      WHERE id = ${nodeId} AND "userId" = ${userId}
      UNION ALL
      SELECT n.id, n."parentNodeId", s.path || n.id, s.depth + 1
      FROM nodes n
      JOIN subtree s ON n."parentNodeId" = s.id
      WHERE n."userId" = ${userId}
        AND s.depth < 64
        AND NOT (n.id = ANY(s.path))
    )
    SELECT id FROM subtree WHERE id = ${targetParentId} LIMIT 1;
  `;
}

export async function executeNodeMoveTransaction(
  userId: string,
  nodeId: string,
  targetWorkspaceId: string,
  parentNodeId: string | null,
  isCrossWorkspace: boolean,
) {
  return prisma.$transaction(async (tx) => {
    // Serialize hierarchy moves per user to prevent concurrent A->B / B->A cycles
    await acquireUserAdvisoryLock(tx, 'workspace', userId);

    if (parentNodeId) {
      if (parentNodeId === nodeId) {
        throw new BadRequestError('A container cannot be moved into itself');
      }
      const targetParent = await tx.node.findFirst({
        where: { id: parentNodeId, userId },
        select: { id: true, workspaceId: true },
      });
      if (!targetParent) {
        throw new BadRequestError('Target parent container not found');
      }
      if (targetParent.workspaceId !== targetWorkspaceId) {
        throw new BadRequestError('Target parent container does not belong to the target workspace');
      }
      const descendantRows = await tx.$queryRaw<{ id: string }[]>`
        WITH RECURSIVE subtree AS (
          SELECT id, ARRAY[id] AS path, 0 AS depth
          FROM nodes
          WHERE id = ${nodeId} AND "userId" = ${userId}
          UNION ALL
          SELECT n.id, s.path || n.id, s.depth + 1
          FROM nodes n
          JOIN subtree s ON n."parentNodeId" = s.id
          WHERE n."userId" = ${userId}
            AND s.depth < 64
            AND NOT (n.id = ANY(s.path))
        )
        SELECT id FROM subtree WHERE id = ${parentNodeId} LIMIT 1;
      `;
      if (descendantRows.length > 0) {
        throw new BadRequestError('Cannot move a container into its own descendant');
      }
    }

    if (isCrossWorkspace) {
      await tx.$executeRaw`
        WITH RECURSIVE subtree AS (
          SELECT id, ARRAY[id] AS path, 0 AS depth
          FROM nodes
          WHERE id = ${nodeId} AND "userId" = ${userId}
          UNION ALL
          SELECT n.id, s.path || n.id, s.depth + 1
          FROM nodes n
          JOIN subtree s ON n."parentNodeId" = s.id
          WHERE n."userId" = ${userId}
            AND s.depth < 64
            AND NOT (n.id = ANY(s.path))
        )
        UPDATE nodes SET "workspaceId" = ${targetWorkspaceId}, "updatedAt" = NOW()
        WHERE "userId" = ${userId} AND id IN (SELECT id FROM subtree);
      `;

      await tx.$executeRaw`
        WITH RECURSIVE subtree AS (
          SELECT id, ARRAY[id] AS path, 0 AS depth
          FROM nodes
          WHERE id = ${nodeId} AND "userId" = ${userId}
          UNION ALL
          SELECT n.id, s.path || n.id, s.depth + 1
          FROM nodes n
          JOIN subtree s ON n."parentNodeId" = s.id
          WHERE n."userId" = ${userId}
            AND s.depth < 64
            AND NOT (n.id = ANY(s.path))
        )
        UPDATE resources SET "workspaceId" = ${targetWorkspaceId}, "updatedAt" = NOW()
        WHERE "userId" = ${userId} AND "parentNodeId" IN (SELECT id FROM subtree);
      `;
    }

    return tx.node.update({
      where: { id: nodeId },
      data: {
        parentNodeId,
        workspaceId: targetWorkspaceId,
      },
      include: {
        _count: {
          select: {
            children: true,
            resources: true,
          },
        },
      },
    });
  });
}

export async function reorderNodeRecord(nodeId: string, sortOrder: number) {
  return prisma.node.update({
    where: { id: nodeId },
    data: { sortOrder },
  });
}

export async function batchUpdateNodeSortOrders(
  userId: string,
  items: Array<{ id: string; sortOrder: number }>,
) {
  if (items.length === 0) return [];
  const values = items.map((item) => Prisma.sql`(${item.id}::text, ${item.sortOrder}::numeric(16,8))`);
  await prisma.$executeRaw`
    UPDATE nodes AS n
    SET "sortOrder" = v.sort_order, "updatedAt" = NOW()
    FROM (VALUES ${Prisma.join(values)}) AS v(id, sort_order)
    WHERE n.id = v.id AND n."userId" = ${userId};
  `;
  return items;
}

export async function createNodeWithResources(
  userId: string,
  workspaceId: string,
  data: {
    name: string;
    nodeType: NodeTypeValue;
    parentNodeId?: string | null;
    resourceIds: string[];
  },
) {
  return prisma.$transaction(async (tx) => {
    const node = await tx.node.create({
      data: {
        name: data.name,
        nodeType: data.nodeType,
        workspaceId,
        parentNodeId: data.parentNodeId ?? null,
        userId,
      },
    });

    await tx.resource.updateMany({
      where: {
        id: { in: data.resourceIds },
        userId,
      },
      data: {
        workspaceId,
        parentNodeId: node.id,
      },
    });

    return tx.node.findUniqueOrThrow({
      where: { id: node.id },
      include: {
        _count: {
          select: {
            children: true,
            resources: true,
          },
        },
      },
    });
  });
}

