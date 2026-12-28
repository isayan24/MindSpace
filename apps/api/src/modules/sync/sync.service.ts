import { ADMIN_ERROR_CODES } from '@mindspace/shared';
import { MAX_DOCUMENT_SIZE_BYTES, MAX_NOTE_CONTENT_LENGTH } from '@mindspace/validation';
import { prisma } from '@mindspace/db';
import { getBucketName, getSignedUploadUrl } from '../../core/storage/s3.js';
import {
  cleanupObjectKeysAsync,
  deleteOwnedObjectsAndReclaimQuotaTx,
} from '../../core/storage/cascade-cleanup.js';
import { upsertSyncTombstonesTx } from './sync-tombstone.js';
import { AppError, BadRequestError } from '../../core/errors/index.js';
import { env } from '../../config/env.js';
import {
  acquireUserAdvisoryLock,
  checkStorageQuota,
  checkWorkspaceLimit,
  hasActiveRestriction,
  validateIncomingSizeBytes,
  type UserAccessContext,
} from '../auth/access-enforcement.js';
import { normalizeUrl, scrapeMetadata } from '../resources/metadata.js';
import { urlScrapeQueue } from '../resources/scrape-queue.js';
import type {
  SyncOperationInput,
  SyncOperationResult,
  SyncPullResponse,
  PresignedUploadBody,
  PresignedUploadResponse,
} from './sync.schema.js';

function validateSyncHttpUrl(rawUrl: unknown): string {
  if (typeof rawUrl !== 'string' || !rawUrl.trim()) {
    throw new BadRequestError('URL must be a non-empty string.', 'INVALID_URL');
  }
  let parsed: URL;
  try {
    parsed = new URL(rawUrl);
  } catch {
    throw new BadRequestError('Invalid URL format.', 'INVALID_URL');
  }
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw new BadRequestError('URL must use http or https protocol.', 'INVALID_URL');
  }
  return rawUrl;
}

function validateSyncTextContent(raw: unknown): string | null {
  if (raw === null || raw === undefined) return null;
  if (typeof raw !== 'string') {
    throw new BadRequestError('Text content must be a string.', 'INVALID_PAYLOAD');
  }
  if (raw.length > MAX_NOTE_CONTENT_LENGTH) {
    throw new BadRequestError('Note content exceeds the 2 MB limit.', 'PAYLOAD_TOO_LARGE');
  }
  return raw;
}

function slugify(text: string): string {
  return text
    .toLowerCase()
    .trim()
    .replace(/[^\w\s-]/g, '')
    .replace(/[\s_-]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

export async function processSyncBatch(
  userId: string,
  operations: SyncOperationInput[],
  userAccess?: Partial<UserAccessContext>,
): Promise<SyncOperationResult[]> {
  const results: SyncOperationResult[] = [];

  // Prefetch existing workspace ownership & count once per batch when workspace CREATE ops exist
  const wsCreateIds = operations
    .filter((o) => o.entityType === 'workspace' && o.operation === 'CREATE')
    .map((o) => o.entityId);
  const prefetchedWorkspaces = new Map<string, string>();
  let remainingWorkspaces: number | null = null;

  if (wsCreateIds.length > 0) {
    const existingRows = await prisma.workspace.findMany({
      where: { id: { in: wsCreateIds } },
      select: { id: true, userId: true },
    });
    for (const row of existingRows) {
      prefetchedWorkspaces.set(row.id, row.userId);
    }
    if (userAccess?.workspaceLimit !== null && userAccess?.workspaceLimit !== undefined) {
      const currentCount = await prisma.workspace.count({ where: { userId } });
      remainingWorkspaces = Math.max(0, userAccess.workspaceLimit - currentCount);
    }
  }

  for (const op of operations) {
    const now = Date.now();

    try {
      const result = await prisma.$transaction(
        async (tx) => {
          // 1. Idempotency Check: verify ownership so opIds cannot collide/leak across users
          const existingOp = await tx.syncOperation.findUnique({
            where: { opId: op.opId },
          });

          if (existingOp) {
            if (existingOp.userId !== userId) {
              throw new AppError('Operation ID belongs to another user.', 403, 'FORBIDDEN');
            }
            return {
              opId: op.opId,
              status: existingOp.status as 'APPLIED' | 'APPLIED_WITH_FALLBACK',
              serverTimestamp: existingOp.appliedAt.getTime(),
              replayed: true,
              createdWorkspace: false,
            };
          }

          let opStatus: 'APPLIED' | 'APPLIED_WITH_FALLBACK' = 'APPLIED';
          let createdWorkspace = false;
          let deletedWorkspace = false;
          let deletedObjectKeys: string[] = [];

          if (op.entityType === 'workspace') {
            if (op.operation === 'CREATE') {
            const name = op.payload.name || 'Untitled Workspace';
            const baseSlug = op.payload.slug || slugify(name) || `workspace-${now}`;
            const existingOwnerId = prefetchedWorkspaces.get(op.entityId);
            if (existingOwnerId && existingOwnerId !== userId) {
              throw new AppError('Workspace ID belongs to another user.', 403, 'FORBIDDEN');
            }
            const isNewWorkspace = !existingOwnerId;
            if (isNewWorkspace) {
              await acquireUserAdvisoryLock(tx, 'workspace', userId);
            }
            // ALWAYS verify ownership inside the transaction (even when workspaceLimit is null)
            // so concurrent cross-tenant CREATE with the same ID cannot overwrite another user's row.
            const liveExisting = await tx.workspace.findUnique({
              where: { id: op.entityId },
              select: { userId: true },
            });
            if (liveExisting && liveExisting.userId !== userId) {
              throw new AppError('Workspace ID belongs to another user.', 403, 'FORBIDDEN');
            }
            if (!liveExisting && remainingWorkspaces !== null) {
              const liveCount = await tx.workspace.count({ where: { userId } });
              if (!checkWorkspaceLimit(liveCount, userAccess!.workspaceLimit!)) {
                remainingWorkspaces = 0;
                throw new AppError(
                  `Workspace limit reached (${userAccess!.workspaceLimit}).`,
                  403,
                  ADMIN_ERROR_CODES.WORKSPACE_LIMIT_REACHED,
                );
              }
            }
            // Deduplicate slug for this user so offline duplicate workspace names never fail with P2002
            let uniqueSlug = baseSlug;
            if (!liveExisting) {
              for (let suffix = 0; suffix < 20; suffix++) {
                const candidate = suffix === 0 ? baseSlug : `${baseSlug}-${suffix}`;
                const clash = await tx.workspace.findFirst({
                  where: { userId, slug: candidate },
                  select: { id: true },
                });
                if (!clash || clash.id === op.entityId) {
                  uniqueSlug = candidate;
                  break;
                }
                if (suffix === 19) {
                  uniqueSlug = `${baseSlug}-${Date.now().toString(36)}`;
                }
              }
            }
            await tx.workspace.upsert({
              where: { id: op.entityId },
              create: {
                id: op.entityId,
                userId,
                name,
                slug: uniqueSlug,
                ...(op.payload.icon !== undefined ? { icon: op.payload.icon } : {}),
                ...(op.payload.color !== undefined ? { color: op.payload.color } : {}),
              },
              update: {
                name,
                ...(op.payload.slug !== undefined ? { slug: op.payload.slug } : {}),
                ...(op.payload.icon !== undefined ? { icon: op.payload.icon } : {}),
                ...(op.payload.color !== undefined ? { color: op.payload.color } : {}),
              },
            });
            createdWorkspace = !liveExisting;
          } else if (op.operation === 'UPDATE') {
            const data: Record<string, any> = {};
            if (op.payload.name) data.name = op.payload.name;
            if (op.payload.slug) data.slug = op.payload.slug;
            if (op.payload.icon !== undefined) data.icon = op.payload.icon;
            if (op.payload.color !== undefined) data.color = op.payload.color;
            if (Object.keys(data).length > 0) {
              await tx.workspace.updateMany({
                where: { id: op.entityId, userId },
                data,
              });
            }
          } else if (op.operation === 'DELETE') {
            await acquireUserAdvisoryLock(tx, 'workspace', userId);
            const targetWs = await tx.workspace.findFirst({
              where: { id: op.entityId, userId },
              select: { id: true },
            });
            if (targetWs) {
              const [childNodes, childResources, scratchpad] = await Promise.all([
                tx.node.findMany({ where: { workspaceId: op.entityId, userId }, select: { id: true } }),
                tx.resource.findMany({
                  where: { workspaceId: op.entityId, userId },
                  select: { id: true, objectId: true },
                }),
                tx.scratchpad.findFirst({
                  where: { workspaceId: op.entityId, userId },
                  select: { id: true },
                }),
              ]);
              const objectIds = childResources
                .map((r) => r.objectId)
                .filter((id): id is string => Boolean(id));
              const deletedAt = new Date(now);
              await upsertSyncTombstonesTx(tx, userId, [
                { entityType: 'workspace', entityId: op.entityId, deletedAt },
                ...childNodes.map((n) => ({
                  entityType: 'node' as const,
                  entityId: n.id,
                  deletedAt,
                })),
                ...childResources.map((r) => ({
                  entityType: 'resource' as const,
                  entityId: r.id,
                  deletedAt,
                })),
                ...(scratchpad
                  ? [{ entityType: 'scratchpad' as const, entityId: scratchpad.id, deletedAt }]
                  : []),
              ]);
              const delWs = await tx.workspace.deleteMany({
                where: { id: op.entityId, userId },
              });
              deletedWorkspace = delWs.count > 0;
              if (objectIds.length > 0) {
                deletedObjectKeys = await deleteOwnedObjectsAndReclaimQuotaTx(tx, userId, objectIds);
              }
            }
          }
        } else if (op.entityType === 'node') {
          if (op.operation === 'CREATE') {
            const existingNode = await tx.node.findUnique({
              where: { id: op.entityId },
              select: { userId: true },
            });
            if (existingNode && existingNode.userId !== userId) {
              throw new AppError('Folder ID belongs to another user.', 403, 'FORBIDDEN');
            }

            const workspaceId = op.payload.workspaceId;
            if (!workspaceId || typeof workspaceId !== 'string') {
              throw new BadRequestError('Workspace ID is required for folder creation.');
            }
            const targetWorkspace = await tx.workspace.findFirst({
              where: { id: workspaceId, userId },
              select: { id: true },
            });
            if (!targetWorkspace) {
              throw new AppError('Target workspace not found.', 403, 'FORBIDDEN');
            }

            let parentNodeId: string | null = op.payload.parentNodeId ?? null;
            if (parentNodeId) {
              const parentExists = await tx.node.findFirst({
                where: { id: parentNodeId, userId, workspaceId },
                select: { id: true },
              });
              if (!parentExists) {
                parentNodeId = null;
                opStatus = 'APPLIED_WITH_FALLBACK';
              }
            }

            await tx.node.upsert({
              where: { id: op.entityId },
              create: {
                id: op.entityId,
                userId,
                workspaceId,
                parentNodeId,
                name: op.payload.name || 'Untitled Folder',
                nodeType: op.payload.nodeType || 'MANUAL',
                sourceGroupKey: op.payload.sourceGroupKey ?? null,
                sortOrder: op.payload.sortOrder ?? 0,
                ...(op.payload.icon !== undefined ? { icon: op.payload.icon } : {}),
                ...(op.payload.color !== undefined ? { color: op.payload.color } : {}),
              },
              update: {
                workspaceId,
                parentNodeId,
                name: op.payload.name || 'Untitled Folder',
                nodeType: op.payload.nodeType || 'MANUAL',
                sourceGroupKey: op.payload.sourceGroupKey ?? null,
                sortOrder: op.payload.sortOrder ?? 0,
                ...(op.payload.icon !== undefined ? { icon: op.payload.icon } : {}),
                ...(op.payload.color !== undefined ? { color: op.payload.color } : {}),
              },
            });
          } else if (op.operation === 'UPDATE') {
            const nodeData: Record<string, any> = {};
            if (op.payload.name) nodeData.name = op.payload.name;
            if (op.payload.icon !== undefined) nodeData.icon = op.payload.icon;
            if (op.payload.color !== undefined) nodeData.color = op.payload.color;
            if (Object.keys(nodeData).length > 0) {
              await tx.node.updateMany({
                where: { id: op.entityId, userId },
                data: nodeData,
              });
            }
          } else if (op.operation === 'MOVE') {
            await acquireUserAdvisoryLock(tx, 'workspace', userId);
            const currentNode = await tx.node.findFirst({
              where: { id: op.entityId, userId },
              select: { id: true, workspaceId: true },
            });
            if (!currentNode) {
              throw new AppError('Folder not found.', 404, 'NODE_NOT_FOUND');
            }
            const targetWorkspaceId: string = op.payload.workspaceId || currentNode.workspaceId;
            if (op.payload.workspaceId) {
              const targetWorkspace = await tx.workspace.findFirst({
                where: { id: targetWorkspaceId, userId },
                select: { id: true },
              });
              if (!targetWorkspace) {
                throw new AppError('Target workspace not found.', 403, 'FORBIDDEN');
              }
            }

            let parentNodeId: string | null = op.payload.parentNodeId ?? null;
            if (parentNodeId) {
              const parentExists = await tx.node.findFirst({
                where: { id: parentNodeId, userId, workspaceId: targetWorkspaceId },
                select: { id: true },
              });
              let createsCycle = parentNodeId === op.entityId;
              if (parentExists && !createsCycle) {
                const descendantRows = await tx.$queryRaw<{ id: string }[]>`
                  WITH RECURSIVE subtree AS (
                    SELECT id, ARRAY[id] AS path, 0 AS depth
                    FROM nodes
                    WHERE id = ${op.entityId} AND "userId" = ${userId}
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
                createsCycle = descendantRows.length > 0;
              }
              if (!parentExists || createsCycle) {
                parentNodeId = null;
                opStatus = 'APPLIED_WITH_FALLBACK';
              }
            }

            const isCrossWorkspace = targetWorkspaceId !== currentNode.workspaceId;
            if (isCrossWorkspace) {
              await tx.$executeRaw`
                WITH RECURSIVE subtree AS (
                  SELECT id, ARRAY[id] AS path, 0 AS depth
                  FROM nodes
                  WHERE id = ${op.entityId} AND "userId" = ${userId}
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
                  WHERE id = ${op.entityId} AND "userId" = ${userId}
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

            await tx.node.updateMany({
              where: { id: op.entityId, userId },
              data: { workspaceId: targetWorkspaceId, parentNodeId },
            });
          } else if (op.operation === 'REORDER') {
            await tx.node.updateMany({
              where: { id: op.entityId, userId },
              data: { sortOrder: op.payload.sortOrder ?? 0 },
            });
          } else if (op.operation === 'DELETE') {
            await acquireUserAdvisoryLock(tx, 'workspace', userId);
            const subtreeRows = await tx.$queryRaw<{ id: string }[]>`
              WITH RECURSIVE subtree AS (
                SELECT id, ARRAY[id] AS path, 0 AS depth
                FROM nodes
                WHERE id = ${op.entityId} AND "userId" = ${userId}
                UNION ALL
                SELECT n.id, s.path || n.id, s.depth + 1
                FROM nodes n
                JOIN subtree s ON n."parentNodeId" = s.id
                WHERE n."userId" = ${userId}
                  AND s.depth < 64
                  AND NOT (n.id = ANY(s.path))
              )
              SELECT DISTINCT id FROM subtree;
            `;
            const subtreeIds = subtreeRows.map((r) => r.id);
            if (subtreeIds.length > 0) {
              const childResources = await tx.resource.findMany({
                where: { userId, parentNodeId: { in: subtreeIds } },
                select: { id: true, objectId: true },
              });
              const objectIds = childResources
                .map((r) => r.objectId)
                .filter((id): id is string => Boolean(id));
              const deletedAt = new Date(now);
              await upsertSyncTombstonesTx(tx, userId, [
                ...subtreeIds.map((id) => ({
                  entityType: 'node' as const,
                  entityId: id,
                  deletedAt,
                })),
                ...childResources.map((r) => ({
                  entityType: 'resource' as const,
                  entityId: r.id,
                  deletedAt,
                })),
              ]);
              await tx.node.deleteMany({
                where: { id: op.entityId, userId },
              });
              if (objectIds.length > 0) {
                deletedObjectKeys = await deleteOwnedObjectsAndReclaimQuotaTx(tx, userId, objectIds);
              }
            }
          }
        } else if (op.entityType === 'resource') {
          if (op.operation === 'CREATE') {
            const existingResource = await tx.resource.findUnique({
              where: { id: op.entityId },
              select: { userId: true },
            });
            if (existingResource && existingResource.userId !== userId) {
              throw new AppError('Resource ID belongs to another user.', 403, 'FORBIDDEN');
            }

            let workspaceId: string | null = op.payload.workspaceId ?? null;
            if (workspaceId) {
              const targetWorkspace = await tx.workspace.findFirst({
                where: { id: workspaceId, userId },
                select: { id: true },
              });
              if (!targetWorkspace) {
                workspaceId = null;
                opStatus = 'APPLIED_WITH_FALLBACK';
              }
            }

            let parentNodeId: string | null = workspaceId ? (op.payload.parentNodeId ?? null) : null;
            if (parentNodeId && workspaceId) {
              const parentExists = await tx.node.findFirst({
                where: { id: parentNodeId, userId, workspaceId },
                select: { id: true },
              });
              if (!parentExists) {
                parentNodeId = null;
                opStatus = 'APPLIED_WITH_FALLBACK';
              }
            }

            let objectId: string | null = op.payload.objectId ?? null;
            if (objectId) {
              const ownedObject = await tx.object.findFirst({
                where: { id: objectId, userId },
                select: { id: true },
              });
              if (!ownedObject) {
                throw new AppError('Referenced media object belongs to another user or does not exist.', 403, 'FORBIDDEN');
              }
            }

            const resolvedTextContent = validateSyncTextContent(
              op.payload.textContent ?? op.payload.content,
            );
            const validatedUrl =
              op.payload.url !== undefined && op.payload.url !== null
                ? validateSyncHttpUrl(op.payload.url)
                : null;

            await tx.resource.upsert({
              where: { id: op.entityId },
              create: {
                id: op.entityId,
                userId,
                workspaceId,
                parentNodeId,
                type: op.payload.type || 'URL',
                title: op.payload.title || 'Untitled Resource',
                description: op.payload.description ?? null,
                url: validatedUrl,
                textContent: resolvedTextContent,
                objectId,
                domain: op.payload.domain ?? null,
                mimeType: op.payload.mimeType ?? null,
                metadata: op.payload.metadata ?? {},
                sortOrder: op.payload.sortOrder ?? 0,
              },
              update: {
                workspaceId,
                parentNodeId,
                title: op.payload.title || 'Untitled Resource',
                description: op.payload.description ?? null,
                url: validatedUrl,
                textContent: resolvedTextContent,
                objectId,
                domain: op.payload.domain ?? null,
                mimeType: op.payload.mimeType ?? null,
                metadata: op.payload.metadata ?? {},
                sortOrder: op.payload.sortOrder ?? 0,
              },
            });
          } else if (op.operation === 'UPDATE') {
            const data: Record<string, any> = {};
            if (op.payload.title !== undefined) data.title = op.payload.title;
            if (op.payload.description !== undefined) data.description = op.payload.description;
            if (op.payload.content !== undefined || op.payload.textContent !== undefined) {
              data.textContent = validateSyncTextContent(
                op.payload.textContent ?? op.payload.content,
              );
            }
            if (op.payload.url !== undefined) {
              if (op.payload.url === null) {
                data.url = null;
                data.domain = null;
              } else {
                const validated = validateSyncHttpUrl(op.payload.url);
                try {
                  const normalized = normalizeUrl(validated);
                  data.url = normalized.normalizedUrl;
                  data.domain = normalized.domain;
                } catch {
                  data.url = validated;
                }
              }
            }
            if (
              op.payload.metadata !== undefined &&
              op.payload.metadata !== null &&
              typeof op.payload.metadata === 'object' &&
              !Array.isArray(op.payload.metadata)
            ) {
              const existingMetaRow = await tx.resource.findFirst({
                where: { id: op.entityId, userId },
                select: { metadata: true },
              });
              const currentMeta =
                existingMetaRow?.metadata &&
                typeof existingMetaRow.metadata === 'object' &&
                !Array.isArray(existingMetaRow.metadata)
                  ? (existingMetaRow.metadata as Record<string, unknown>)
                  : {};
              data.metadata = { ...currentMeta, ...(op.payload.metadata as Record<string, unknown>) };
            }

            if (Object.keys(data).length > 0) {
              await tx.resource.updateMany({
                where: { id: op.entityId, userId },
                data,
              });
            }
          } else if (op.operation === 'MOVE') {
            let workspaceId: string | null = op.payload.workspaceId ?? null;
            if (workspaceId) {
              const targetWorkspace = await tx.workspace.findFirst({
                where: { id: workspaceId, userId },
                select: { id: true },
              });
              if (!targetWorkspace) {
                workspaceId = null;
                opStatus = 'APPLIED_WITH_FALLBACK';
              }
            }

            let parentNodeId: string | null = workspaceId ? (op.payload.parentNodeId ?? null) : null;
            if (parentNodeId && workspaceId) {
              const parentExists = await tx.node.findFirst({
                where: { id: parentNodeId, userId, workspaceId },
                select: { id: true },
              });
              if (!parentExists) {
                parentNodeId = null;
                opStatus = 'APPLIED_WITH_FALLBACK';
              }
            }

            await tx.resource.updateMany({
              where: { id: op.entityId, userId },
              data: {
                workspaceId,
                parentNodeId,
              },
            });
          } else if (op.operation === 'REORDER') {
            await tx.resource.updateMany({
              where: { id: op.entityId, userId },
              data: { sortOrder: op.payload.sortOrder ?? 0 },
            });
          } else if (op.operation === 'DELETE') {
            const existingRes = await tx.resource.findFirst({
              where: { id: op.entityId, userId },
              select: { id: true, objectId: true },
            });
            if (existingRes) {
              await upsertSyncTombstonesTx(tx, userId, [
                {
                  entityType: 'resource',
                  entityId: op.entityId,
                  deletedAt: new Date(now),
                },
              ]);
              await tx.resource.deleteMany({
                where: { id: op.entityId, userId },
              });
              if (existingRes.objectId) {
                deletedObjectKeys = await deleteOwnedObjectsAndReclaimQuotaTx(
                  tx,
                  userId,
                  [existingRes.objectId],
                );
              }
            }
          }
        } else if (op.entityType === 'annotation') {
          if (op.operation === 'CREATE') {
            const existingAnnotation = await tx.annotation.findUnique({
              where: { id: op.entityId },
              select: { userId: true },
            });
            if (existingAnnotation && existingAnnotation.userId !== userId) {
              throw new AppError('Annotation ID belongs to another user.', 403, 'FORBIDDEN');
            }

            let resourceId: string | null = op.payload.resourceId ?? null;
            if (resourceId) {
              const ownedResource = await tx.resource.findFirst({
                where: { id: resourceId, userId },
                select: { id: true },
              });
              if (!ownedResource) {
                resourceId = null;
                opStatus = 'APPLIED_WITH_FALLBACK';
              }
            }

            await tx.annotation.upsert({
              where: { id: op.entityId },
              create: {
                id: op.entityId,
                userId,
                resourceId,
                url: op.payload.url,
                exactText: op.payload.exactText,
                prefixText: op.payload.prefixText ?? null,
                suffixText: op.payload.suffixText ?? null,
                domSelector: op.payload.domSelector ?? null,
                color: op.payload.color || 'yellow',
                note: op.payload.note ?? null,
              },
              update: {
                resourceId,
                url: op.payload.url,
                exactText: op.payload.exactText,
                prefixText: op.payload.prefixText ?? null,
                suffixText: op.payload.suffixText ?? null,
                domSelector: op.payload.domSelector ?? null,
                color: op.payload.color || 'yellow',
                note: op.payload.note ?? null,
              },
            });
          } else if (op.operation === 'UPDATE') {
            const data: Record<string, any> = {};
            if (op.payload.color !== undefined) data.color = op.payload.color;
            if (op.payload.note !== undefined) data.note = op.payload.note;
            if (op.payload.resourceId !== undefined) {
              if (op.payload.resourceId) {
                const ownedResource = await tx.resource.findFirst({
                  where: { id: op.payload.resourceId, userId },
                  select: { id: true },
                });
                data.resourceId = ownedResource ? op.payload.resourceId : null;
              } else {
                data.resourceId = null;
              }
            }
            if (Object.keys(data).length > 0) {
              await tx.annotation.updateMany({
                where: { id: op.entityId, userId },
                data,
              });
            }
          } else if (op.operation === 'DELETE') {
            const delAnn = await tx.annotation.deleteMany({
              where: { id: op.entityId, userId },
            });
            if (delAnn.count > 0) {
              await upsertSyncTombstonesTx(tx, userId, [
                {
                  entityType: 'annotation',
                  entityId: op.entityId,
                  deletedAt: new Date(now),
                },
              ]);
            }
          }
        } else if (op.entityType === 'scratchpad') {
          if (op.operation === 'UPSERT' || op.operation === 'CREATE' || op.operation === 'UPDATE') {
            const workspaceId = op.payload.workspaceId;
            if (!workspaceId || typeof workspaceId !== 'string') {
              throw new BadRequestError('Workspace ID is required for scratchpad');
            }

            const ownedWorkspace = await tx.workspace.findFirst({
              where: { id: workspaceId, userId },
              select: { id: true },
            });
            if (!ownedWorkspace) {
              throw new AppError('Workspace not found.', 403, 'FORBIDDEN');
            }

            const existingScratchpad = await tx.scratchpad.findUnique({
              where: { workspaceId },
              select: { userId: true, version: true },
            });

            if (existingScratchpad) {
              if (existingScratchpad.userId !== userId) {
                throw new AppError('Scratchpad belongs to another user.', 403, 'FORBIDDEN');
              }
              await tx.scratchpad.update({
                where: { workspaceId },
                data: {
                  elements: op.payload.elements ?? [],
                  appState: op.payload.appState ?? {},
                  files: op.payload.files ?? {},
                  version: (existingScratchpad.version || 0) + 1,
                  updatedAt: new Date(now),
                },
              });
            } else {
              const rawCreated = op.payload.createdAt ? new Date(op.payload.createdAt) : new Date(now);
              const createdAt = Number.isNaN(rawCreated.getTime()) ? new Date(now) : rawCreated;
              await tx.scratchpad.create({
                data: {
                  id: op.entityId,
                  workspaceId,
                  userId,
                  elements: op.payload.elements ?? [],
                  appState: op.payload.appState ?? {},
                  files: op.payload.files ?? {},
                  version: op.payload.version ?? 1,
                  createdAt,
                  updatedAt: new Date(now),
                },
              });
            }
          } else if (op.operation === 'DELETE') {
            const delPad = await tx.scratchpad.deleteMany({
              where: { id: op.entityId, userId },
            });
            if (delPad.count > 0) {
              await upsertSyncTombstonesTx(tx, userId, [
                {
                  entityType: 'scratchpad',
                  entityId: op.entityId,
                  deletedAt: new Date(now),
                },
              ]);
            }
          }
        }

        // Record operation in idempotency table
        await tx.syncOperation.create({
          data: {
            opId: op.opId,
            userId,
            status: opStatus,
            appliedAt: new Date(now),
          },
        });

        return {
          opId: op.opId,
          status: opStatus,
          serverTimestamp: now,
          replayed: false,
          createdWorkspace,
          deletedWorkspace,
          deletedObjectKeys,
        };
      },
      {
        maxWait: 5000,
        timeout: 15000,
      });

      if ('deletedObjectKeys' in result && result.deletedObjectKeys && result.deletedObjectKeys.length > 0) {
        cleanupObjectKeysAsync(result.deletedObjectKeys);
      }

      // Update local batch tracking only after the transaction has committed
      if (op.entityType === 'workspace' && !result.replayed) {
        if (op.operation === 'CREATE') {
          prefetchedWorkspaces.set(op.entityId, userId);
          if (result.createdWorkspace && remainingWorkspaces !== null) {
            remainingWorkspaces = Math.max(0, remainingWorkspaces - 1);
          }
        } else if (op.operation === 'DELETE' && 'deletedWorkspace' in result && result.deletedWorkspace) {
          prefetchedWorkspaces.delete(op.entityId);
          if (remainingWorkspaces !== null) {
            remainingWorkspaces += 1;
          }
        }
      }

      results.push({
        opId: result.opId,
        status: result.status,
        serverTimestamp: result.serverTimestamp,
      });

      // Bounded asynchronous URL metadata enrichment for newly created URL bookmarks
      // Skipped on idempotent replays and when NO_URL_SCRAPE restriction is active.
      if (
        !result.replayed &&
        !hasActiveRestriction(userAccess?.restrictions, 'NO_URL_SCRAPE') &&
        (result.status === 'APPLIED' || result.status === 'APPLIED_WITH_FALLBACK') &&
        op.entityType === 'resource' &&
        op.operation === 'CREATE' &&
        op.payload?.type === 'URL' &&
        op.payload?.url
      ) {
        const queued = urlScrapeQueue.enqueue(async () => {
          try {
            const { normalizedUrl, domain } = normalizeUrl(op.payload.url);
            const meta = await scrapeMetadata(normalizedUrl, domain);
            if (!meta.title && !meta.description && !meta.imageUrl) return;
            // Re-read current row so background enrichment never clobbers concurrent user edits
            const current = await prisma.resource.findFirst({
              where: { id: op.entityId, userId },
              select: { title: true, description: true, domain: true, metadata: true },
            });
            if (!current) return;
            const currentMeta =
              current.metadata && typeof current.metadata === 'object' && !Array.isArray(current.metadata)
                ? (current.metadata as Record<string, unknown>)
                : {};
            const shouldUpdateTitle =
              !current.title ||
              current.title === 'Untitled Resource' ||
              current.title === domain ||
              current.title === op.payload.url;
            await prisma.resource.updateMany({
              where: { id: op.entityId, userId },
              data: {
                ...(shouldUpdateTitle && meta.title ? { title: meta.title } : {}),
                ...(!current.description && meta.description ? { description: meta.description } : {}),
                domain: current.domain || domain,
                metadata: {
                  ...currentMeta,
                  ...(!currentMeta.ogImage && meta.imageUrl ? { ogImage: meta.imageUrl } : {}),
                  ...(!currentMeta.favicon && meta.favicon ? { favicon: meta.favicon } : {}),
                  ...(!currentMeta.siteName && meta.siteName ? { siteName: meta.siteName } : {}),
                  ...(!currentMeta.canonicalUrl && meta.canonicalUrl
                    ? { canonicalUrl: meta.canonicalUrl }
                    : {}),
                },
                updatedAt: new Date(),
              },
            });
          } catch (err) {
            console.warn(`[SyncService] Background URL enrichment failed for ${op.entityId}:`, err);
          }
        });
        if (!queued) {
          console.warn(`[SyncService] Scrape queue full; skipping enrichment for ${op.entityId}`);
        }
      }
    } catch (err: any) {
      console.error(`[SyncService] Error processing op ${op.opId}:`, err);
      const safeErrorMessage =
        err instanceof AppError
          ? err.message
          : env.NODE_ENV === 'production'
            ? 'Failed to process operation'
            : err?.message || 'Failed to process operation';
      results.push({
        opId: op.opId,
        status: 'FAILED',
        error: safeErrorMessage,
        serverTimestamp: now,
      });
    }
  }

  return results;
}

export function parseSyncCursor(cursor?: string): { date: Date; tieId: string | null } {
  if (!cursor) return { date: new Date(0), tieId: null };
  const sepIndex = cursor.indexOf('|');
  const isoPart = sepIndex === -1 ? cursor : cursor.slice(0, sepIndex);
  const tieId = sepIndex === -1 ? null : cursor.slice(sepIndex + 1);
  if (sepIndex !== -1 && !tieId) {
    throw new BadRequestError('Invalid sync cursor format.', 'INVALID_CURSOR');
  }
  const parsed = new Date(isoPart);
  if (!isoPart || Number.isNaN(parsed.getTime())) {
    throw new BadRequestError('Invalid sync cursor timestamp.', 'INVALID_CURSOR');
  }
  return { date: parsed, tieId };
}

export function compareAsciiIds(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0;
}

export async function getSyncDeltas(
  userId: string,
  cursor?: string
): Promise<SyncPullResponse['data']> {
  const { date: cursorDate, tieId: cursorTieId } = parseSyncCursor(cursor);
  const now = new Date();
  const buildUpdatedFilter = () =>
    cursorTieId
      ? {
          OR: [
            { updatedAt: { gt: cursorDate } },
            { updatedAt: cursorDate, id: { gt: cursorTieId } },
          ],
        }
      : { updatedAt: { gt: cursorDate } };
  const buildDeletedFilter = () =>
    cursorTieId
      ? {
          OR: [
            { deletedAt: { gt: cursorDate } },
            { deletedAt: cursorDate, id: { gt: cursorTieId } },
          ],
        }
      : { deletedAt: { gt: cursorDate } };

  const SYNC_PULL_MAX_PER_ENTITY = 500;
  const [workspaces, nodes, resources, annotations, scratchpads, tombstones] = await Promise.all([
    prisma.workspace.findMany({
      where: { userId, ...buildUpdatedFilter() },
      include: {
        _count: {
          select: { nodes: true, resources: true },
        },
      },
      orderBy: [{ updatedAt: 'asc' }, { id: 'asc' }],
      take: SYNC_PULL_MAX_PER_ENTITY + 1,
    }),
    prisma.node.findMany({
      where: { userId, ...buildUpdatedFilter() },
      include: {
        _count: {
          select: { children: true, resources: true },
        },
      },
      orderBy: [{ updatedAt: 'asc' }, { id: 'asc' }],
      take: SYNC_PULL_MAX_PER_ENTITY + 1,
    }),
    prisma.resource.findMany({
      where: { userId, ...buildUpdatedFilter() },
      include: {
        object: {
          select: {
            id: true,
            bucket: true,
            objectKey: true,
            sizeBytes: true,
            mimeType: true,
          },
        },
      },
      orderBy: [{ updatedAt: 'asc' }, { id: 'asc' }],
      take: SYNC_PULL_MAX_PER_ENTITY + 1,
    }),
    prisma.annotation.findMany({
      where: { userId, ...buildUpdatedFilter() },
      orderBy: [{ updatedAt: 'asc' }, { id: 'asc' }],
      take: SYNC_PULL_MAX_PER_ENTITY + 1,
    }),
    prisma.scratchpad.findMany({
      where: { userId, ...buildUpdatedFilter() },
      orderBy: [{ updatedAt: 'asc' }, { id: 'asc' }],
      take: SYNC_PULL_MAX_PER_ENTITY + 1,
    }),
    prisma.syncTombstone.findMany({
      where: { userId, ...buildDeletedFilter() },
      orderBy: [{ deletedAt: 'asc' }, { id: 'asc' }],
      take: SYNC_PULL_MAX_PER_ENTITY + 1,
    }),
  ]);

  const hasMore =
    workspaces.length > SYNC_PULL_MAX_PER_ENTITY ||
    nodes.length > SYNC_PULL_MAX_PER_ENTITY ||
    resources.length > SYNC_PULL_MAX_PER_ENTITY ||
    annotations.length > SYNC_PULL_MAX_PER_ENTITY ||
    scratchpads.length > SYNC_PULL_MAX_PER_ENTITY ||
    tombstones.length > SYNC_PULL_MAX_PER_ENTITY;

  const slicedWorkspaces = workspaces.slice(0, SYNC_PULL_MAX_PER_ENTITY);
  const slicedNodes = nodes.slice(0, SYNC_PULL_MAX_PER_ENTITY);
  const slicedResources = resources.slice(0, SYNC_PULL_MAX_PER_ENTITY);
  const slicedAnnotations = annotations.slice(0, SYNC_PULL_MAX_PER_ENTITY);
  const slicedScratchpads = scratchpads.slice(0, SYNC_PULL_MAX_PER_ENTITY);
  const slicedTombstones = tombstones.slice(0, SYNC_PULL_MAX_PER_ENTITY);

  // Use composite keyset cursor (timestamp|id) when truncated so rows sharing the exact
  // same millisecond timestamp (e.g. createMany tombstones or bulk sort updates) are never skipped.
  let nextCursor = now.toISOString();
  if (hasMore) {
    const candidates: Array<{ ts: number; id: string }> = [];
    const pushIfTruncated = (
      fullLen: number,
      slice: Array<{ id: string }>,
      getTime: (item: any) => number,
    ) => {
      if (fullLen > SYNC_PULL_MAX_PER_ENTITY && slice.length > 0) {
        const last = slice[slice.length - 1]!;
        candidates.push({ ts: getTime(last), id: last.id });
      }
    };
    pushIfTruncated(workspaces.length, slicedWorkspaces, (x) => x.updatedAt.getTime());
    pushIfTruncated(nodes.length, slicedNodes, (x) => x.updatedAt.getTime());
    pushIfTruncated(resources.length, slicedResources, (x) => x.updatedAt.getTime());
    pushIfTruncated(annotations.length, slicedAnnotations, (x) => x.updatedAt.getTime());
    pushIfTruncated(scratchpads.length, slicedScratchpads, (x) => x.updatedAt.getTime());
    pushIfTruncated(tombstones.length, slicedTombstones, (x) => x.deletedAt.getTime());
    if (candidates.length > 0) {
      candidates.sort((a, b) => a.ts - b.ts || compareAsciiIds(a.id, b.id));
      const earliest = candidates[0]!;
      nextCursor = `${new Date(earliest.ts).toISOString()}|${earliest.id}`;
    }
  }

  const deletedWorkspaces = slicedTombstones
    .filter((t) => t.entityType === 'workspace')
    .map((t) => t.entityId);
  const deletedNodes = slicedTombstones
    .filter((t) => t.entityType === 'node')
    .map((t) => t.entityId);
  const deletedResources = slicedTombstones
    .filter((t) => t.entityType === 'resource')
    .map((t) => t.entityId);
  const deletedAnnotations = slicedTombstones
    .filter((t) => t.entityType === 'annotation')
    .map((t) => t.entityId);
  const deletedScratchpads = slicedTombstones
    .filter((t) => t.entityType === 'scratchpad')
    .map((t) => t.entityId);

  return {
    nextCursor,
    hasMore,
    workspaces: {
      upserted: slicedWorkspaces,
      deletedIds: deletedWorkspaces,
    },
    nodes: {
      upserted: slicedNodes,
      deletedIds: deletedNodes,
    },
    resources: {
      upserted: slicedResources,
      deletedIds: deletedResources,
    },
    annotations: {
      upserted: slicedAnnotations,
      deletedIds: deletedAnnotations,
    },
    scratchpads: {
      upserted: slicedScratchpads,
      deletedIds: deletedScratchpads,
    },
  };
}

export async function createPresignedUpload(
  userId: string,
  data: PresignedUploadBody,
  storageQuotaBytes?: bigint | null,
): Promise<PresignedUploadResponse['data']> {
  // Align MIME policy with desktop capture & REST uploads per BD-2:
  // Active content types (SVG/HTML/XML) are allowed in storage and ALWAYS served
  // with Content-Disposition: attachment, nosniff, and sandbox CSP by applySafeFileHeaders.
  const incomingBytes = validateIncomingSizeBytes(data.sizeBytes);
  if (incomingBytes > BigInt(MAX_DOCUMENT_SIZE_BYTES)) {
    throw new BadRequestError(
      `File size exceeds the ${MAX_DOCUMENT_SIZE_BYTES / (1024 * 1024)} MB limit.`,
      'FILE_TOO_LARGE',
    );
  }
  const bucket = getBucketName();
  const safeObjectId = data.objectId.replace(/[^a-zA-Z0-9_-]/g, '_');
  const sanitizedFilename = data.originalFilename.replace(/[^a-zA-Z0-9._-]/g, '_');
  const objectKey = `users/${userId}/images/${Date.now()}-${safeObjectId}-${sanitizedFilename}`;

  // Bind exact ContentLength into the signed PUT URL before DB mutation so signing errors never orphan rows
  const uploadUrl = await getSignedUploadUrl(objectKey, data.mimeType, 900, data.sizeBytes);

  // Atomically check ownership, enforce storageQuotaBytes under advisory lock,
  // upsert Object record, and adjust User.storageUsedBytes by the exact byte delta.
  await prisma.$transaction(async (tx) => {
    await acquireUserAdvisoryLock(tx, 'storage', userId);

    const [existing, user] = await Promise.all([
      tx.object.findUnique({
        where: { id: data.objectId },
        select: { userId: true, sizeBytes: true, objectKey: true },
      }),
      tx.user.findUnique({
        where: { id: userId },
        select: { storageUsedBytes: true, storageQuotaBytes: true },
      }),
    ]);

    if (existing && existing.userId !== userId) {
      throw new AppError('Object ID belongs to another user.', 403, 'FORBIDDEN');
    }

    const usedBytes = user?.storageUsedBytes ?? 0n;
    const effectiveQuota = user ? user.storageQuotaBytes : (storageQuotaBytes ?? null);
    const existingBytes = existing?.sizeBytes ?? 0n;
    const check = checkStorageQuota(usedBytes, incomingBytes, effectiveQuota, existingBytes);

    if (!check.allowed) {
      throw new AppError(
        'Storage quota exceeded for your account.',
        413,
        ADMIN_ERROR_CODES.STORAGE_QUOTA_EXCEEDED,
        {
          usedBytes: usedBytes.toString(),
          incomingBytes: incomingBytes.toString(),
          quotaBytes: effectiveQuota!.toString(),
        },
      );
    }

    await tx.object.upsert({
      where: { id: data.objectId },
      create: {
        id: data.objectId,
        userId,
        storageProvider: 's3',
        bucket,
        objectKey,
        originalFilename: data.originalFilename,
        mimeType: data.mimeType,
        sizeBytes: incomingBytes,
        checksum: data.checksum ?? null,
      },
      update: {
        bucket,
        objectKey,
        originalFilename: data.originalFilename,
        mimeType: data.mimeType,
        sizeBytes: incomingBytes,
        checksum: data.checksum ?? null,
      },
    });

    await tx.user.update({
      where: { id: userId },
      data: { storageUsedBytes: check.projectedBytes },
    });
  });

  // Do not delete superseded objectKey on presign issuance; wait until upload confirmation
  // or orphan cleanup so a failed/aborted PUT cannot destroy the existing object.

  return {
    uploadUrl,
    objectKey,
    bucket,
    objectId: data.objectId,
  };
}

