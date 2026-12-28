import { prisma } from '@mindspace/db';
import { Prisma } from '@prisma/client';
import { createObjectWithQuota, deleteObjectWithQuota } from '../auth/access-enforcement.js';

export async function findWorkspaceForUser(workspaceId: string, userId: string) {
  return prisma.workspace.findFirst({
    where: { id: workspaceId, userId },
  });
}

export async function findNodeForUser(nodeId: string, userId: string) {
  return prisma.node.findFirst({
    where: { id: nodeId, userId },
  });
}

export async function findResourcesList(where: Prisma.ResourceWhereInput) {
  return prisma.resource.findMany({
    where,
    include: {
      object: true,
    },
    orderBy: [{ sortOrder: 'asc' }, { createdAt: 'desc' }],
  });
}

export async function findResourceDetail(userId: string, resourceId: string) {
  return prisma.resource.findFirst({
    where: { id: resourceId, userId },
    include: {
      workspace: {
        select: { id: true, name: true, slug: true },
      },
      parentNode: {
        select: { id: true, name: true },
      },
      object: true,
    },
  });
}

export async function findResourceBasic(userId: string, resourceId: string) {
  return prisma.resource.findFirst({
    where: { id: resourceId, userId },
    include: {
      object: true,
    },
  });
}

export async function createResourceRecord(data: Prisma.ResourceUncheckedCreateInput) {
  return prisma.resource.create({
    data,
  });
}

export async function updateResourceRecord(
  resourceId: string,
  data: Prisma.ResourceUncheckedUpdateInput,
) {
  return prisma.resource.update({
    where: { id: resourceId },
    data,
  });
}

export async function deleteResourceRecord(resourceId: string, userId?: string) {
  return prisma.$transaction(async (tx) => {
    const res = await tx.resource.findUnique({ where: { id: resourceId }, select: { userId: true } });
    const targetUserId = userId || res?.userId;
    if (targetUserId) {
      await tx.syncTombstone.create({
        data: {
          userId: targetUserId,
          entityType: 'resource',
          entityId: resourceId,
        },
      });
    }
    return tx.resource.delete({
      where: { id: resourceId },
    });
  });
}

export async function createObjectRecord(
  data: Prisma.ObjectUncheckedCreateInput,
  fallbackQuotaBytes?: bigint | null,
) {
  return createObjectWithQuota(data, fallbackQuotaBytes);
}

export async function findObjectById(objectId: string) {
  return prisma.object.findUnique({
    where: { id: objectId },
  });
}

export async function deleteObjectRecord(objectId: string) {
  return deleteObjectWithQuota(objectId);
}

export async function reorderResourceRecord(resourceId: string, sortOrder: number) {
  return prisma.resource.update({
    where: { id: resourceId },
    data: { sortOrder },
  });
}

export async function batchUpdateResourceSortOrders(
  userId: string,
  items: Array<{ id: string; sortOrder: number }>,
) {
  if (items.length === 0) return [];
  const values = items.map((item) => Prisma.sql`(${item.id}::text, ${item.sortOrder}::numeric(16,8))`);
  await prisma.$executeRaw`
    UPDATE resources AS r
    SET "sortOrder" = v.sort_order, "updatedAt" = NOW()
    FROM (VALUES ${Prisma.join(values)}) AS v(id, sort_order)
    WHERE r.id = v.id AND r."userId" = ${userId};
  `;
  return items;
}

