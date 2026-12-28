import type { FastifyRequest, FastifyReply } from 'fastify';
import { validateBody, validateQuery } from '../../core/validation/index.js';
import {
  PresignedUploadBodySchema,
  SyncBatchBodySchema,
  SyncPullQuerySchema,
  type SyncBatchBody,
  type SyncPullQuery,
  type PresignedUploadBody,
} from './sync.schema.js';
import * as syncService from './sync.service.js';

export async function batchPush(
  request: FastifyRequest<{ Body: SyncBatchBody }>,
  reply: FastifyReply
) {
  const userId = request.user!.id;
  const parsed = validateBody(SyncBatchBodySchema, request.body ?? { operations: [] });
  const processed = await syncService.processSyncBatch(userId, parsed.operations, request.userAccess);
  return reply.send({ data: { processed } });
}

export async function pullDeltas(
  request: FastifyRequest<{ Querystring: SyncPullQuery }>,
  reply: FastifyReply
) {
  const userId = request.user!.id;
  const parsed = validateQuery(SyncPullQuerySchema, request.query ?? {});
  const data = await syncService.getSyncDeltas(userId, parsed.cursor);
  return reply.send({ data });
}

export async function presignedUpload(
  request: FastifyRequest<{ Body: PresignedUploadBody }>,
  reply: FastifyReply
) {
  const userId = request.user!.id;
  const parsed = validateBody(PresignedUploadBodySchema, request.body);
  const data = await syncService.createPresignedUpload(
    userId,
    parsed,
    request.userAccess?.storageQuotaBytes,
  );
  return reply.send({ data });
}

